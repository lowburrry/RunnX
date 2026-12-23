/**
 * The social side of the app. Choices and the photo live on the device, so
 * they work before there is an account; everything about other runners comes
 * from the server and is never made up.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { digestStringAsync, CryptoDigestAlgorithm } from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import * as api from '@/data/social';
import { STARTING_SHARING, type Sharing } from '@/domain/profile';
import { supabase } from '@/lib/supabase';

const STORAGE_KEY = 'runnx/social/v1';
const FRESH_MS = 15_000;
const LINK_SECONDS = 300;

interface Prefs {
  /** The photo as a data URI, kept here until there's an account to save it to. */
  photo?: string;
  sharing: Sharing;
  findable: boolean;
  byEmail: boolean;
  private: boolean;
  /** Year social features open, for runners who are too young now. */
  opensIn?: number;
  /** An invite link that was opened and not answered yet. */
  invite?: string;
  /** Last league week whose result was shown. */
  seenResult?: string;
}

/**
 * off: this build has no backend. account: needs an account. join: has one, no social profile yet.
 * soon: the social tables aren't live. offline: couldn't load.
 */
export type SocialStage = 'loading' | 'off' | 'account' | 'join' | 'soon' | 'offline' | 'suspended' | 'in';

interface Snapshot {
  ready: boolean;
  prefs: Prefs;
  stage: SocialStage;
  home: api.Home | null;
  links: Record<string, string>;
  ageSaved?: boolean;
}

const STARTING_PREFS: Prefs = { sharing: STARTING_SHARING, findable: true, byEmail: false, private: false };

let snapshot: Snapshot = { ready: false, prefs: STARTING_PREFS, stage: supabase ? 'loading' : 'off', home: null, links: {} };
let loading: Promise<void> | null = null;
let refreshing: Promise<void> | null = null;
let loadedAt = 0;
let linkedAt = 0;
let owner: string | null = null;
const listeners = new Set<() => void>();

function emit(patch: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((l) => l());
}

export function savePrefs(patch: Partial<Prefs>) {
  if (!snapshot.ready) {
    void load().then(() => savePrefs(patch));
    return;
  }
  emit({ prefs: { ...snapshot.prefs, ...patch } });
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot.prefs)).catch(() => {});
}

function load() {
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      const saved = raw ? (JSON.parse(raw) as Partial<Prefs>) : {};
      emit({ ready: true, prefs: { ...STARTING_PREFS, ...saved, sharing: { ...STARTING_SHARING, ...saved.sharing }, ...(snapshot.prefs.invite && { invite: snapshot.prefs.invite }) } });
    })
    .catch(() => emit({ ready: true }));
  return loading;
}

async function link(people: { photo?: string | null }[]) {
  const viewer = owner;
  if (Date.now() - linkedAt > (LINK_SECONDS - 60) * 1000) {
    linkedAt = Date.now();
    snapshot = { ...snapshot, links: {} };
  }
  const missing = [...new Set(people.flatMap((p) => (p.photo && !snapshot.links[p.photo] ? [p.photo] : [])))];
  if (!missing.length) return;
  const links = await api.signPhotos(missing, LINK_SECONDS).catch(() => ({}));
  if (viewer === owner) emit({ links: { ...snapshot.links, ...links } });
}

/** Loads a list or profile and the photos in it. */
export async function withPhotos<T extends { photo?: string | null }>(request: Promise<T[]>): Promise<T[]> {
  const people = await request;
  await link(people);
  return people;
}

async function fetchAll() {
  await load();
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user || user.is_anonymous) {
    owner = null;
    return emit({ stage: 'account', home: null, links: {}, ageSaved: false });
  }
  if (owner !== user.id) {
    emit({ stage: 'loading', home: null, links: {}, ageSaved: false });
    if (owner) savePrefs({ ...STARTING_PREFS, photo: undefined, seenResult: undefined, opensIn: undefined });
  }
  owner = user.id;
  try {
    const home = await api.fetchHome();
    if (owner !== user.id) return;
    if (!home) {
      const age = await api.socialAge();
      if (owner !== user.id) return;
      savePrefs({ opensIn: age.opensIn ?? undefined });
      return emit({ stage: 'join', home: null, ageSaved: age.saved });
    }
    const { me } = home;
    emit({ stage: 'in', home });
    savePrefs({ sharing: { ...STARTING_SHARING, ...me.show }, findable: me.findable, byEmail: me.byEmail, private: me.private, opensIn: undefined });
    await link([me, ...home.friends, ...home.requests, ...home.suggestions, ...home.nudges, ...(home.league.rows ?? [])]);
  } catch (e) {
    const code = e instanceof api.SocialError ? e.code : '';
    if (code === 'not_ready') emit({ stage: 'soon', home: null });
    else if (code === 'suspended') emit({ stage: 'suspended', home: null });
    else if (!snapshot.home) emit({ stage: 'offline' });
  }
}

export function refreshSocial(force = false): Promise<void> {
  if (refreshing) return force ? refreshing.then(() => refreshSocial(true)) : refreshing;
  if (!force && snapshot.home && Date.now() - loadedAt < FRESH_MS) return Promise.resolve();
  refreshing = fetchAll().finally(() => {
    loadedAt = Date.now();
    refreshing = null;
  });
  return refreshing;
}

supabase?.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT') {
    owner = null;
    emit({ stage: 'account', home: null, links: {}, ageSaved: false });
    savePrefs({ ...STARTING_PREFS, photo: undefined, seenResult: undefined, opensIn: undefined });
  } else if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && session && session.user.id !== owner && !session.user.is_anonymous) {
    // Supabase holds a lock while this runs, so ask for data afterwards.
    setTimeout(() => refreshSocial(true), 0);
  }
});

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
const getSnapshot = () => snapshot;

/** Social state for a screen; refreshes when the screen comes into view. */
export function useSocial() {
  const s = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useFocusEffect(
    useCallback(() => {
      refreshSocial();
    }, []),
  );
  return s;
}

/** A link to show for a photo path; data URIs are used as they are. */
export function usePhotoLink(photo?: string | null): string | undefined {
  const { links } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (!photo) return undefined;
  return photo.startsWith('data:') ? photo : links[photo];
}

/** The runner's own details, from their social profile or this device. */
export function useOwnFace(name: string) {
  const { home, prefs } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    load();
  }, []);
  return { name: home?.me.name ?? name, color: home?.me.color, photo: home?.me.photo ?? prefs.photo };
}

function requireReachableProfile() {
  if (snapshot.stage === 'offline' || snapshot.stage === 'loading') throw new api.SocialError('offline');
}

/** Changes what others see: on this device now, and on the server if there's a profile there. */
export async function changeSharing(patch: { sharing?: Partial<Sharing>; findable?: boolean; byEmail?: boolean; private?: boolean }) {
  requireReachableProfile();
  const before = snapshot.prefs;
  const { sharing, ...rest } = patch;
  savePrefs({ ...rest, sharing: { ...before.sharing, ...sharing } });
  if (snapshot.stage !== 'in') return;
  try {
    await api.update({ ...rest, ...(sharing && { show: sharing }) });
    if (snapshot.home) emit({ home: { ...snapshot.home, me: { ...snapshot.home.me, ...rest, show: { ...snapshot.home.me.show, ...sharing } } } });
  } catch (e) {
    savePrefs({ sharing: before.sharing, findable: before.findable, byEmail: before.byEmail, private: before.private });
    throw e;
  }
}

async function publishPhoto(photo: string) {
  if (!owner) return;
  const path = await api.uploadPhoto(owner, photo);
  await api.update({ photo: path });
  await api.clearPhotos(owner, path).catch(() => {});
}

export async function savePhoto(photo: string) {
  requireReachableProfile();
  if (snapshot.stage === 'in') {
    await publishPhoto(photo);
    await refreshSocial(true);
  }
  savePrefs({ photo });
}

export async function removePhoto() {
  requireReachableProfile();
  if (snapshot.stage === 'in' && owner) {
    await api.update({ photo: null });
    await api.clearPhotos(owner);
    await refreshSocial(true);
  }
  savePrefs({ photo: undefined });
}

export async function joinSocial({ birthYear, ...profile }: { name: string; username: string; birthYear?: number }) {
  const age = await api.socialAge(birthYear);
  savePrefs({ opensIn: age.opensIn ?? undefined });
  emit({ ageSaved: age.saved });
  if (age.opensIn) return false;
  const { prefs } = snapshot;
  await api.join({
    ...profile,
    terms: true,
    show: prefs.sharing,
    findable: prefs.findable,
    byEmail: prefs.byEmail,
    private: prefs.private,
    utcOffset: -new Date().getTimezoneOffset(),
  });
  // The profile is already made, so a photo that fails to upload can be added again later.
  if (prefs.photo) await publishPhoto(prefs.photo).catch(() => {});
  await refreshSocial(true);
  return true;
}

/** Compares contacts' email addresses with runners who said they can be found that way. Nothing is kept. */
export async function findContacts(emails: string[]) {
  const clean = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter((e) => e.includes('@')))].slice(0, 3000);
  const hashes = await Promise.all(clean.map((e) => digestStringAsync(CryptoDigestAlgorithm.SHA256, e)));
  return withPhotos(api.matchContacts(hashes));
}

/** Deletes the account, or fails without having touched the runs. */
export async function deleteAccount() {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  if (!data.session) throw new api.SocialError('account_needed');
  await api.deleteAccount(data.session.user.id);
}
