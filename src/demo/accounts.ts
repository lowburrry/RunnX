/** What the demo's stand-in server remembers, all of it in this browser. */
import { addDays, mondayOf } from '@/domain/dates';
import type { Sharing } from '@/domain/profile';
import type { NudgeId } from '@/data/social';
import type { State } from '@/state/store';

import { BLOCKED, FRIENDS, NUDGES_IN, ONLY_FOLLOWERS, ONLY_FOLLOWING, REQUESTS, SAMPLE_ME } from './people';

export interface Tie {
  accepted: boolean;
  since: string;
}

export interface Social {
  name: string;
  username: string;
  color: string;
  photo: string | null;
  joined: string;
  private: boolean;
  findable: boolean;
  byEmail: boolean;
  show: Partial<Sharing>;
  /** Runners this account follows, and runners who follow it. */
  follows: Record<string, Tie>;
  followers: Record<string, Tie>;
  /** Weeks kept together before this one, by friend. */
  together: Record<string, number>;
  blocked: string[];
  dismissed: string[];
  nudgesIn: { id: string; message: NudgeId }[];
  /** When a nudge was last sent, by friend. */
  nudged: Record<string, string>;
  invite?: string;
  league?: { active: boolean; rank: number; /** First day of the week the pack is in. */ week: string; last: LastWeek | null };
}

export interface LastWeek {
  week: string;
  place: number | null;
  result: 'up' | 'stay' | 'down' | 'away';
  rank: number;
}

export interface Account {
  id: string;
  guest: boolean;
  bornYear?: number;
  backup?: { state: State; updatedAt: string };
  social?: Social;
}

export interface Accounts {
  /** Who is signed in on this device. */
  session: string | null;
  /** The account the sign-in screen opens. */
  known: string | null;
  list: Record<string, Account>;
  /** Uploaded photos, by path. */
  photos: Record<string, string>;
}

export const ACCOUNTS_KEY = 'accounts';

export const emptyAccounts = (): Accounts => ({ session: null, known: null, list: {}, photos: {} });

export const newSocial = (name: string, username: string): Social => ({
  name, username, color: '#FF6B2C', photo: null, joined: new Date().toISOString().slice(0, 7),
  private: false, findable: true, byEmail: false, show: {},
  follows: {}, followers: {}, together: {}, blocked: [], dismissed: [], nudgesIn: [], nudged: {},
});

export function sampleAccounts(state: State, today: string): Accounts {
  const tie = (daysAgo: number, accepted = true): Tie => ({ accepted, since: new Date(Date.now() - daysAgo * 86400000).toISOString() });
  const ties = (ids: string[], daysAgo: number, accepted = true) => Object.fromEntries(ids.map((id) => [id, tie(daysAgo, accepted)]));
  const friends = FRIENDS.map(([id]) => id);
  const social: Social = {
    ...newSocial('Alex', 'alex.runs'),
    joined: addDays(today, -84).slice(0, 7),
    show: { pbs: 'friends', weeklyKm: 'friends', plan: 'friends', races: 'everyone' },
    follows: { ...ties(friends, 70), ...ties(ONLY_FOLLOWING, 40) },
    followers: { ...ties(friends, 70), ...ties(ONLY_FOLLOWERS, 3), ...ties(REQUESTS, 1, false) },
    together: Object.fromEntries(FRIENDS),
    blocked: BLOCKED,
    nudgesIn: NUDGES_IN,
    // A week behind, so opening the league closes last week and gives it a result.
    league: { active: true, rank: 1, week: addDays(mondayOf(today), -7), last: null },
  };
  const me: Account = { id: SAMPLE_ME, guest: false, bornYear: 1994, backup: { state, updatedAt: new Date().toISOString() }, social };
  return { ...emptyAccounts(), session: SAMPLE_ME, known: SAMPLE_ME, list: { [SAMPLE_ME]: me } };
}
