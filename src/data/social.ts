/**
 * The social backend. Every call goes through one of the social_* functions in
 * supabase/migrations/20261222120000_social.sql, which decide what the caller
 * may see. Nothing here reads another runner's data directly.
 */
import type { ProfileItems, Sharing } from '@/domain/profile';
import { supabase } from '@/lib/supabase';

export interface Person {
  id: string;
  name: string;
  color: string;
  /** Missing when the runner is private and you don't know each other. */
  username?: string;
  /** Path in the photos bucket. */
  photo?: string | null;
  masked: boolean;
}

export type FollowState = 'yes' | 'asked' | 'no';

export interface ListedPerson extends Person {
  iFollow: FollowState;
  followsMe: boolean;
}

export interface Me extends Person {
  username: string;
  photoHidden: boolean;
  teen: boolean;
  private: boolean;
  findable: boolean;
  byEmail: boolean;
  show: Partial<Sharing>;
  joined: string;
  following: number;
  followers: number;
}

export interface RunnerProfile extends ListedPerson {
  private: boolean;
  /** Only reachable through their own invite link. */
  inviteOnly: boolean;
  joined: string;
  following: number;
  followers: number;
  friends: boolean;
  items: ProfileItems;
  /** Friends only. */
  done?: number | null;
  target?: number | null;
  together?: number;
  nudged?: boolean;
}

export type Friend = Omit<RunnerProfile, 'items'>;

export interface LeagueRow extends Person {
  done: number;
  target: number;
  kept: boolean;
  kept4: number;
  place: number;
  rank: number;
  me: boolean;
}

export interface League {
  joined: boolean;
  rank: number;
  away?: boolean;
  /** Different days with a run, before joining. */
  days?: number;
  week?: string | null;
  last?: { week: string; place: number | null; result: 'up' | 'stay' | 'down' | 'away'; rank: number } | null;
  rows?: LeagueRow[];
}

export type NudgeId = 'fancy' | 'cheer' | 'easy' | 'proud';

export interface Home {
  me: Me;
  league: League;
  friends: Friend[];
  requests: Person[];
  suggestions: (Person & { followsMe: boolean; mutual: number })[];
  nudges: (Person & { message: NudgeId })[];
}

export interface ProfilePatch {
  name?: string;
  username?: string;
  color?: string;
  photo?: string | null;
  private?: boolean;
  findable?: boolean;
  byEmail?: boolean;
  utcOffset?: number;
  show?: Partial<Sharing>;
}

export type ReportReason = 'photo' | 'name' | 'harassment' | 'off-topic' | 'pretending' | 'cheating' | 'safety';

export const NUDGES: { id: NudgeId; text: string; icon: string }[] = [
  { id: 'fancy', text: 'Fancy a run this week?', icon: 'walk' },
  { id: 'cheer', text: 'You’ve got this!', icon: 'megaphone' },
  { id: 'easy', text: 'Easy does it. Short counts too.', icon: 'leaf' },
  { id: 'proud', text: 'Great running lately!', icon: 'heart' },
];

const MESSAGES: Record<string, string> = {
  not_ready: 'This isn’t switched on yet. Check back soon.',
  photo: 'The photo didn’t save. Try again in a moment.',
  account_needed: 'You need an account for this. If you’ve just made one, confirm your email first.',
  not_joined: 'Set up your profile first.',
  suspended: 'Your social profile is paused while someone looks into a report.',
  too_young: 'Friends and leagues aren’t open to you yet.',
  birth_year: 'Use a valid four-digit birth year.',
  offline: 'Couldn’t save that online. Try again when you’re connected.',
  photo_cleanup: 'Couldn’t clear your uploaded photos. Your account hasn’t been deleted. Please try again.',
  terms_needed: 'Please agree to the house rules first.',
  name_not_ok: 'That name won’t work here. Try another one.',
  username_not_ok: 'Usernames are 3 to 20 letters, numbers, dots or underscores. Try another one.',
  username_taken: 'Someone already has that username. Try another one.',
  not_found: 'We can’t find that runner.',
  invite_only: 'This runner adds friends with an invite link only.',
  invite_expired: 'This invite has expired. Ask your friend for a new one.',
  own_invite: 'That’s your own invite. Send it to a friend.',
  friends_only: 'You can nudge someone once you follow each other.',
  already_nudged: 'You’ve nudged them today. Tomorrow is another day.',
  too_many: 'That’s a lot in one go. Try again tomorrow.',
  league_locked: 'Your runs are still being saved. Try again in a moment.',
};

export class SocialError extends Error {
  constructor(readonly code: string) {
    super(MESSAGES[code] ?? 'We couldn’t reach RunnX. Check your connection and try again.');
  }
}

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new SocialError('off');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new SocialError(error.code === 'PGRST202' ? 'not_ready' : error.message);
  return data as T;
}

export const fetchHome = () => call<Home | null>('social_home');
export const socialAge = (year?: number) => call<{ saved: boolean; opensIn: number | null }>('social_age', { p_year: year ?? null });
export const join = (p: ProfilePatch & { name: string; username: string; terms: true }) => call<void>('social_join', { p });
export const update = (p: ProfilePatch) => call<void>('social_update', { p });
export const fetchProfile = (id: string) => call<RunnerProfile>('social_profile', { p_id: id });
export const fetchPeople = (kind: 'following' | 'followers' | 'blocked') => call<ListedPerson[]>('social_people', { p_kind: kind });
export const search = (query: string) => call<ListedPerson[]>('social_search', { p_query: query });
export const follow = (id: string) => call<FollowState>('social_follow', { p_id: id });
export const unfollow = (id: string) => call<void>('social_unfollow', { p_id: id });
export const removeFollower = (id: string) => call<void>('social_remove_follower', { p_id: id });
export const acceptRequest = (id: string) => call<void>('social_accept', { p_id: id });
export const dismiss = (id: string) => call<void>('social_dismiss', { p_id: id });
export const inviteCode = (fresh = false) => call<string>('social_invite', { p_new: fresh });
export const acceptInvite = (code: string) => call<Person>('social_accept_invite', { p_code: code });
export const nudge = (id: string, message: NudgeId) => call<void>('social_nudge', { p_id: id, p_message: message });
export const nudgesSeen = () => call<void>('social_nudges_seen');
export const block = (id: string) => call<void>('social_block', { p_id: id });
export const unblock = (id: string) => call<void>('social_unblock', { p_id: id });
export const report = (id: string, reason: ReportReason, note: string) => call<void>('social_report', { p_id: id, p_reason: reason, p_note: note });
export const matchContacts = (hashes: string[]) => call<ListedPerson[]>('social_match_contacts', { p_hashes: hashes });
export const joinLeague = () => call<void>('social_league_join');
export const leaveLeague = () => call<void>('social_league_leave');

const BUCKET = 'photos';

/** Saves a JPEG data URI as the runner's photo and returns its path. */
export async function uploadPhoto(userId: string, dataUri: string): Promise<string> {
  if (!supabase) throw new SocialError('off');
  const bytes = Uint8Array.from(atob(dataUri.slice(dataUri.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const path = `${userId}/${Date.now().toString(36)}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw new SocialError('photo');
  return path;
}

/** Removes every photo file the runner has stored, or all but one. */
export async function clearPhotos(userId: string, keep?: string): Promise<void> {
  if (!supabase) return;
  const bucket = supabase.storage.from(BUCKET);
  const firstPage = { limit: 100, offset: 0 };
  for (;;) {
    const { data, error } = await bucket.list(userId, firstPage);
    if (error) throw new SocialError('photo');
    const old = data.map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
    if (!old.length) return;
    const removed = await bucket.remove(old);
    if (removed.error || !removed.data.length) throw new SocialError('photo');
    if (data.length < firstPage.limit) return;
  }
}

/** Short-lived links for the photos the runner is allowed to see. */
export async function signPhotos(paths: string[], seconds: number): Promise<Record<string, string>> {
  if (!supabase || !paths.length) return {};
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, seconds);
  return Object.fromEntries((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])));
}

/** Deletes the account and everything stored for it, then signs out. */
export async function deleteAccount(userId: string): Promise<void> {
  await clearPhotos(userId).catch(() => { throw new SocialError('photo_cleanup'); });
  await call<void>('social_delete_account');
  await supabase?.auth.signOut({ scope: 'local' });
}
