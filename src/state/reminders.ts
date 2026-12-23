/**
 * Reminders on this device: what the runner asked for, and whether they are
 * really on. "On" always means the server has this device and is sending.
 */
import AsyncStorage from '@/lib/storage';
import { useEffect, useSyncExternalStore } from 'react';

import { DEFAULT_REMINDERS, type ReminderSettings } from '@/domain/reminders';
import * as push from '@/lib/push';
import { supabase } from '@/lib/supabase';

const { askPermission, checkServer, connectDevice, disconnectDevice, pushAllowed, pushSupport } =
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  process.env.EXPO_PUBLIC_DEMO === '1' ? (require('@/demo/push') as typeof import('@/demo/push')) : push;

const STORAGE_KEY = 'runnx/reminders/v1';

export type ReminderStatus = 'checking' | Exclude<push.PushSupport, 'ready'> | 'offline' | 'off' | 'on';

interface Snapshot {
  status: ReminderStatus;
  /** The runner said yes, even if this device can't do it yet. */
  wanted: boolean;
  settings: ReminderSettings;
}

let snapshot: Snapshot = { status: 'checking', wanted: false, settings: DEFAULT_REMINDERS };
let loading: Promise<void> | null = null;
/** One thing at a time, so a check on opening the app never undoes a tap. */
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

function emit(patch: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((l) => l());
}

function load() {
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      if (raw) emit(JSON.parse(raw) as Pick<Snapshot, 'wanted' | 'settings'>);
    })
    .catch(() => {});
  return loading;
}

function save(patch: Partial<Pick<Snapshot, 'wanted' | 'settings'>>) {
  emit(patch);
  const { wanted, settings } = snapshot;
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ wanted, settings })).catch(() => {});
}

function next<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => {});
  return run;
}

async function check(): Promise<ReminderStatus> {
  const support = pushSupport();
  if (support !== 'ready') return support;
  try {
    const server = await checkServer();
    if (!server.connected) return 'not-connected';
    if (server.settings) save({ settings: server.settings });
    if (!snapshot.wanted || !pushAllowed()) return 'off';
    await connectDevice(snapshot.settings);
    return 'on';
  } catch (e) {
    console.warn('[reminders] check failed', e);
    return 'offline';
  }
}

/** Looks at the real state again. While reminders are on, it also tells the server the runner was here. */
export const refreshReminders = () =>
  next(async () => {
    await load();
    emit({ status: await check() });
    return snapshot.status;
  });

/** Call straight from a tap. The browser's own question comes first, then this device is connected. */
export async function turnOnReminders(): Promise<ReminderStatus> {
  save({ wanted: true });
  if (pushSupport() === 'ready' && snapshot.status !== 'not-connected') {
    const answer = await askPermission();
    if (answer !== 'granted') save({ wanted: false });
  }
  return refreshReminders();
}

export const turnOffReminders = () =>
  next(async () => {
    await load();
    save({ wanted: false });
    await disconnectDevice().catch(() => {});
    if (snapshot.status === 'on') emit({ status: 'off' });
  });

/** Saves the choices; the server has to accept them, or the old ones come back. */
export const updateReminders = (patch: Partial<ReminderSettings>) =>
  next(async () => {
    const before = snapshot.settings;
    save({ settings: { ...before, ...patch } });
    try {
      await connectDevice(snapshot.settings);
    } catch (e) {
      console.warn('[reminders] save failed', e);
      save({ settings: before });
      emit({ status: 'offline' });
    }
  });

// The next runner on this device decides for themselves.
supabase?.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') setTimeout(turnOffReminders, 0);
});

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

const getSnapshot = () => snapshot;

export function useReminders(): Snapshot {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    refreshReminders();
  }, []);
  return current;
}
