/**
 * A stand-in for the Supabase client in the demo build: same calls, same
 * answers, but everything stays in this browser and nothing goes online. The
 * social rules mirror supabase/migrations/20261222120000_social.sql.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';

import type { FollowState, Friend, Home, League, LeagueRow, ListedPerson, NudgeId, Person, ProfilePatch, RunnerProfile } from '@/data/social';
import { addDays, mondayOf, todayISO } from '@/domain/dates';
import { computeStreak, weekResults } from '@/domain/habitEngine';
import { MOVERS, RANKS, RUNS_TO_UNLOCK } from '@/domain/league';
import { itemsFor } from '@/domain/profile';
import type { State } from '@/state/store';

import { ACCOUNTS_KEY, emptyAccounts, newSocial, type Account, type Accounts, type LastWeek, type Social } from './accounts';
import { HELLO, INVITE, PACK, PEOPLE, doneBy, factsOf, personById, sharingOf, type SamplePerson } from './people';
import storage from './storage';

export const DEMO_EMAIL = 'demo@example.com';
/** Private runners answer a follow request after this long. */
const ANSWER_MS = 20_000;
const NUDGE_REST_MS = 20 * 3600_000;

class Refusal extends Error {}
const refuse = (code: string): never => {
  throw new Refusal(code);
};
const now = () => new Date().toISOString();
const since = (iso?: string) => (iso ? Date.now() - Date.parse(iso) : Infinity);

let accounts: Accounts | null = null;

async function load(): Promise<Accounts> {
  if (!accounts) {
    const raw = await storage.getItem(ACCOUNTS_KEY);
    accounts ??= raw ? (JSON.parse(raw) as Accounts) : emptyAccounts();
  }
  return accounts;
}
const save = () => storage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));

// Signing in -------------------------------------------------------------------

type Listener = (event: string, session: ReturnType<typeof sessionOf>) => void;
const listeners = new Set<Listener>();

function sessionOf(db: Accounts) {
  const account = db.session ? db.list[db.session] : undefined;
  return account ? { user: { id: account.id, is_anonymous: account.guest, email: account.guest ? undefined : DEMO_EMAIL } } : null;
}

function announce(event: string, db: Accounts) {
  const session = sessionOf(db);
  listeners.forEach((l) => l(event, session));
}

async function openSession(event: string, change: (db: Accounts) => void) {
  const db = await load();
  change(db);
  await save();
  announce(event, db);
  const session = sessionOf(db);
  return { data: { session, user: session?.user ?? null }, error: null };
}

const newAccount = (db: Accounts, guest: boolean) => {
  const id = `${Date.now().toString(16).padStart(8, '0').slice(-8)}-0000-4000-8000-000000000002`;
  db.list[id] = { id, guest };
  db.session = id;
  if (!guest) db.known = id;
};

const auth = {
  getSession: async () => ({ data: { session: sessionOf(await load()) }, error: null }),
  onAuthStateChange: (listener: Listener) => {
    listeners.add(listener);
    load().then((db) => listeners.has(listener) && listener('INITIAL_SESSION', sessionOf(db)));
    return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } };
  },
  signInAnonymously: () => openSession('SIGNED_IN', (db) => newAccount(db, true)),
  signUp: () => openSession('SIGNED_IN', (db) => newAccount(db, false)),
  updateUser: () =>
    openSession('USER_UPDATED', (db) => {
      const account = db.session && db.list[db.session];
      if (!account) return;
      account.guest = false;
      db.known = account.id;
    }),
  signInWithPassword: async () => {
    const db = await load();
    const { known } = db;
    if (!known || !db.list[known]) return { data: { session: null, user: null }, error: new Error('There’s no demo account to sign in to yet. Create one first.') };
    return openSession('SIGNED_IN', () => { db.session = known; });
  },
  signOut: () => openSession('SIGNED_OUT', (db) => { db.session = null; }),
  startAutoRefresh: () => {},
  stopAutoRefresh: () => {},
};

// Backup -----------------------------------------------------------------------

const from = (table: string) => ({
  select: () => ({
    eq: (_column: string, userId: string) => ({
      maybeSingle: async () => {
        const backup = table === 'runner_state' ? (await load()).list[userId]?.backup : undefined;
        return { data: backup ? { state: backup.state, updated_at: backup.updatedAt } : null, error: null };
      },
    }),
  }),
  upsert: async (row: { user_id: string; state: State }) => {
    const account = (await load()).list[row.user_id];
    if (account) account.backup = { state: row.state, updatedAt: now() };
    await save();
    return { error: null };
  },
});

// Photos -----------------------------------------------------------------------

const photos = {
  upload: async (path: string, bytes: Uint8Array) => {
    const db = await load();
    let text = '';
    for (const b of bytes) text += String.fromCharCode(b);
    db.photos[path] = `data:image/jpeg;base64,${btoa(text)}`;
    await save();
    return { error: null };
  },
  list: async (folder: string) => ({ data: Object.keys((await load()).photos).filter((p) => p.startsWith(`${folder}/`)).map((p) => ({ name: p.slice(folder.length + 1) })), error: null }),
  remove: async (paths: string[]) => {
    const db = await load();
    for (const path of paths) delete db.photos[path];
    await save();
    return { data: paths, error: null };
  },
  createSignedUrls: async (paths: string[]) => {
    const db = await load();
    return { data: paths.map((path) => ({ path, signedUrl: db.photos[path] })), error: null };
  },
};

// Reading runners --------------------------------------------------------------

type Mine = Account & { social: Social };

/** The signed-in runner's own weeks, from their backup, the way the server counts them. */
function myWeeks(me: Account, today: string) {
  const state = me.backup?.state;
  if (!state?.plan) return [];
  const paused = state.runner.pausedSince;
  const plan = state.plan;
  const frozen = plan.weeks.filter((w) => state.pausedWeeks.includes(w.index) || (state.runner.injuryPaused && paused && addDays(w.startDate, 6) >= paused)).map((w) => w.index);
  const results = weekResults(plan, state.runs, today, frozen).filter((r) => r.week.startDate <= today);
  const past = results.filter((r) => addDays(r.week.startDate, 6) < today);
  return [...computeStreak(past).results, ...results.slice(past.length)].map((r) => {
    const ranked = new Set(state.runs.filter((x) => x.date >= r.week.startDate && x.date <= addDays(r.week.startDate, 6) && x.source !== 'manual' && x.durationMin >= 10).map((x) => x.date)).size;
    return { start: r.week.startDate, target: r.week.targetRuns, done: r.done, ranked: Math.min(ranked, r.week.targetRuns), status: r.status };
  });
}

const follows = (s: Social, id: string) => !!s.follows[id]?.accepted;
const followsMe = (s: Social, id: string) => !!s.followers[id]?.accepted;
const isFriend = (s: Social, id: string) => follows(s, id) && followsMe(s, id);
const followState = (s: Social, id: string): FollowState => (follows(s, id) ? 'yes' : s.follows[id] ? 'asked' : 'no');

function brief(s: Social, p: SamplePerson): Person {
  const known = !p.private || follows(s, p.id) || followsMe(s, p.id);
  return known
    ? { id: p.id, name: p.name, username: p.username, color: p.color, photo: null, masked: false }
    : { id: p.id, name: `${p.name[0]}.`, color: p.color, masked: true };
}
const listed = (s: Social, p: SamplePerson): ListedPerson => ({ ...brief(s, p), iFollow: followState(s, p.id), followsMe: followsMe(s, p.id) });

function together(me: Mine, p: SamplePerson, today: string): number {
  const mine = myWeeks(me, today).at(-1);
  const bothKept = mine?.status === 'kept' && doneBy(p, today) >= p.days.length;
  return (me.social.together[p.id] ?? 0) + (bothKept ? 1 : 0);
}

function view(me: Mine, p: SamplePerson): RunnerProfile {
  const s = me.social;
  const today = todayISO();
  const friends = isFriend(s, p.id);
  const joined = new Date();
  joined.setMonth(joined.getMonth() - p.joinedMonthsAgo, 1);
  return {
    ...listed(s, p),
    private: !!p.private,
    inviteOnly: !!p.inviteOnly && !followsMe(s, p.id),
    joined: joined.toISOString().slice(0, 7),
    following: p.following + (followsMe(s, p.id) ? 1 : 0),
    followers: p.followers + (follows(s, p.id) ? 1 : 0),
    friends,
    items: itemsFor(factsOf(p, today), sharingOf(p), friends ? 'friend' : 'anyone', { hidden: !!p.private, teen: false }),
    ...(friends && { done: doneBy(p, today), target: p.days.length, together: together(me, p, today), nudged: since(s.nudged[p.id]) < NUDGE_REST_MS }),
  };
}

// League -----------------------------------------------------------------------

type Standing = Omit<LeagueRow, 'place' | 'rank'>;

/** Places by share of the week done, then weeks kept lately. Equal runners share a place. */
function placed<T extends Standing>(rows: T[]): (T & { place: number })[] {
  const ahead = (a: T, b: T) => b.done / b.target - a.done / a.target || b.kept4 - a.kept4;
  return rows.map((r) => ({ ...r, place: 1 + rows.filter((o) => ahead(o, r) < 0).length })).sort((a, b) => a.place - b.place || Number(b.me) - Number(a.me));
}

/** The pack in one week: this one so far, or a finished one. */
function standings(me: Mine, week: string, today: string): (Standing & { place: number })[] {
  const s = me.social;
  const weeks = myWeeks(me, today);
  const at = weeks.findIndex((w) => w.start === week);
  const mine = weeks[at];
  const finished = addDays(week, 6) < today;
  const pack = PACK.filter((id) => !s.blocked.includes(id)).map((id): Standing => {
    const p = personById(id)!;
    const done = doneBy(p, finished ? undefined : today);
    return { ...brief(s, p), done, target: p.days.length, kept: done >= p.days.length, kept4: p.kept4, me: false };
  });
  if (!mine) return placed(pack);
  const own: Standing = {
    id: me.id, name: s.name, username: s.username, color: s.color, photo: s.photo, masked: false,
    done: mine.ranked, target: mine.target, kept: mine.status === 'kept', kept4: weeks.slice(Math.max(0, at - 4), at).filter((w) => w.status === 'kept').length, me: true,
  };
  return placed([own, ...pack]);
}

/** Closes last week and moves the runner up or down, once. */
function closeWeek(me: Mine, today: string) {
  const { league } = me.social;
  const week = mondayOf(today);
  if (!league || league.week >= week) return;
  const rows = standings(me, league.week, today);
  const mine = rows.find((r) => r.me);
  const paused = myWeeks(me, today).find((w) => w.start === league.week)?.status === 'paused';
  let result: LastWeek['result'] = 'stay';
  if (!mine || paused) result = 'away';
  else if (mine.done >= mine.target && mine.place <= MOVERS && league.rank < RANKS.length - 1) result = 'up';
  else if (!mine.kept && rows.filter((r) => r.place > mine.place).length < MOVERS && league.rank > 0) result = 'down';
  const rank = league.rank + (result === 'up' ? 1 : result === 'down' ? -1 : 0);
  me.social.league = { ...league, rank, week, last: { week: league.week, place: result === 'away' ? null : mine!.place, result, rank } };
}

const runDays = (me: Account) => new Set(me.backup?.state.runs.map((r) => r.date)).size;

function leagueOf(me: Mine): League {
  const { league } = me.social;
  if (!league?.active) return { joined: false, rank: league?.rank ?? 0, days: runDays(me) };
  const today = todayISO();
  closeWeek(me, today);
  const { rank, week, last } = me.social.league!;
  const away = myWeeks(me, today).at(-1)?.status === 'paused';
  return { joined: true, rank, week, last, away, rows: standings(me, week, today).map((r) => ({ ...r, rank: r.me ? rank : personById(r.id)!.rank })) };
}

// What the app calls -------------------------------------------------------------

function account(db: Accounts): Account {
  const me = db.session ? db.list[db.session] : undefined;
  return me && !me.guest ? me : refuse('account_needed');
}
function member(db: Accounts): Mine {
  const me = account(db);
  return me.social ? (me as Mine) : refuse('not_joined');
}
const find = (s: Social, id: string) => {
  const p = personById(id);
  return p && !s.blocked.includes(id) ? p : refuse('not_found');
};
const makeCode = () => Array.from({ length: 12 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
const validUsername = (name: string) => /^[a-z0-9_.]{3,20}$/.test(name) || refuse('username_not_ok');
const freeUsername = (name: string) => !PEOPLE.some((p) => p.username === name) || refuse('username_taken');

function change(s: Social, { name, username, show, ...patch }: ProfilePatch) {
  if (name !== undefined) s.name = name.trim() || refuse('name_not_ok');
  if (username !== undefined && validUsername(username) && freeUsername(username)) s.username = username;
  for (const key of ['color', 'photo', 'private', 'findable', 'byEmail'] as const) if (patch[key] !== undefined) Object.assign(s, { [key]: patch[key] });
  s.show = { ...s.show, ...show };
}

type Args = Record<string, any>;

/** One entry for each public.social_* function the app calls. */
const CALLS: Record<string, (db: Accounts, args: any) => unknown> = {
  social_home: (db): Home | null => {
    const me = account(db);
    if (!me.social) return null;
    const mine = me as Mine;
    const s = mine.social;
    for (const tie of Object.values(s.follows)) if (!tie.accepted && since(tie.since) > ANSWER_MS) tie.accepted = true;
    const count = (ties: Social['follows']) => Object.values(ties).filter((t) => t.accepted).length;
    const friends = PEOPLE.filter((p) => isFriend(s, p.id));
    return {
      me: {
        id: me.id, name: s.name, username: s.username, color: s.color, photo: s.photo, masked: false, photoHidden: false, teen: false,
        private: s.private, findable: s.findable, byEmail: s.byEmail, show: s.show, joined: s.joined, following: count(s.follows), followers: count(s.followers),
      },
      league: leagueOf(mine),
      friends: friends.map((p): Friend => view(mine, p)).sort((a, b) => (b.together ?? 0) - (a.together ?? 0) || a.name.localeCompare(b.name)),
      requests: PEOPLE.filter((p) => s.followers[p.id]?.accepted === false).map((p) => ({ id: p.id, name: p.name, username: p.username, color: p.color, masked: false })),
      suggestions: PEOPLE.filter((p) => !s.follows[p.id] && !s.blocked.includes(p.id) && !s.dismissed.includes(p.id) && !p.private && (followsMe(s, p.id) || (friends.length > 0 && !!p.mutual)))
        .map((p) => ({ ...brief(s, p), followsMe: followsMe(s, p.id), mutual: friends.length ? p.mutual ?? 0 : 0 }))
        .sort((a, b) => Number(b.followsMe) - Number(a.followsMe) || b.mutual - a.mutual),
      nudges: s.nudgesIn.filter((n) => isFriend(s, n.id)).map((n) => ({ ...brief(s, personById(n.id)!), message: n.message })),
    };
  },
  social_age: (db, { p_year }: { p_year: number | null }) => {
    const me = account(db);
    const year = new Date().getFullYear();
    if (p_year !== null) {
      if (p_year < 1900 || p_year > year) refuse('birth_year');
      me.bornYear ??= p_year;
    }
    const born = me.bornYear;
    return { saved: born !== undefined, opensIn: born !== undefined && year - born - 1 < 13 ? born + 14 : null };
  },
  social_join: (db, { p }: { p: ProfilePatch & { name: string; username: string } }) => {
    const me = account(db);
    if (me.social) return;
    validUsername(p.username);
    freeUsername(p.username);
    me.social = newSocial(p.name, p.username);
    change(me.social, p);
    me.social.followers = Object.fromEntries(HELLO.map((id) => [id, { accepted: true, since: now() }]));
  },
  social_update: (db, { p }: { p: ProfilePatch }) => change(member(db).social, p),
  social_profile: (db, { p_id }: { p_id: string }) => {
    const me = member(db);
    return view(me, find(me.social, p_id));
  },
  social_people: (db, { p_kind }: { p_kind: 'following' | 'followers' | 'blocked' }) => {
    const s = member(db).social;
    const wanted = (p: SamplePerson) => (p_kind === 'blocked' ? s.blocked.includes(p.id) : p_kind === 'following' ? !!s.follows[p.id] : followsMe(s, p.id));
    return PEOPLE.filter(wanted).map((p) => listed(s, p));
  },
  social_search: (db, { p_query }: { p_query: string }) => {
    const s = member(db).social;
    const q = p_query.trim().toLowerCase();
    return PEOPLE.filter((p) => p.username.startsWith(q) && !p.inviteOnly && !s.blocked.includes(p.id)).map((p) => ({ ...listed(s, p), username: p.username }));
  },
  social_follow: (db, { p_id }: { p_id: string }) => {
    const s = member(db).social;
    const p = find(s, p_id);
    if (p.inviteOnly && !followsMe(s, p_id)) refuse('invite_only');
    s.follows[p_id] ??= { accepted: !p.private, since: now() };
    if (p.followsBack) s.followers[p_id] = { accepted: true, since: now() };
    return followState(s, p_id);
  },
  social_unfollow: (db, { p_id }: { p_id: string }) => {
    const s = member(db).social;
    delete s.follows[p_id];
    delete s.together[p_id];
  },
  social_remove_follower: (db, { p_id }: { p_id: string }) => {
    const s = member(db).social;
    delete s.followers[p_id];
    delete s.together[p_id];
  },
  social_accept: (db, { p_id }: { p_id: string }) => {
    const { followers } = member(db).social;
    if (followers[p_id]) followers[p_id] = { accepted: true, since: now() };
  },
  social_dismiss: (db, { p_id }: { p_id: string }) => void member(db).social.dismissed.push(p_id),
  social_invite: (db, { p_new }: { p_new: boolean }) => {
    const s = member(db).social;
    if (!s.invite || p_new) s.invite = makeCode();
    return s.invite;
  },
  social_accept_invite: (db, { p_code }: { p_code: string }) => {
    const s = member(db).social;
    if (p_code === s.invite) refuse('own_invite');
    if (p_code !== INVITE.code || s.blocked.includes(INVITE.from)) refuse('invite_expired');
    s.follows[INVITE.from] = s.followers[INVITE.from] = { accepted: true, since: now() };
    return brief(s, personById(INVITE.from)!);
  },
  social_nudge: (db, { p_id }: { p_id: string; p_message: NudgeId }) => {
    const s = member(db).social;
    if (!isFriend(s, p_id)) refuse('friends_only');
    if (since(s.nudged[p_id]) < NUDGE_REST_MS) refuse('already_nudged');
    s.nudged[p_id] = now();
  },
  social_nudges_seen: (db) => { member(db).social.nudgesIn = []; },
  social_block: (db, { p_id }: { p_id: string }) => {
    const s = member(db).social;
    s.blocked = [...s.blocked.filter((id) => id !== p_id), p_id];
    for (const ties of [s.follows, s.followers, s.together]) delete ties[p_id];
  },
  social_unblock: (db, { p_id }: { p_id: string }) => {
    const s = member(db).social;
    s.blocked = s.blocked.filter((id) => id !== p_id);
  },
  social_report: (db) => void member(db),
  social_match_contacts: async (db, { p_hashes }: { p_hashes: string[] }) => {
    const s = member(db).social;
    const found: ListedPerson[] = [];
    for (const p of PEOPLE) {
      if (p.email && !s.blocked.includes(p.id) && p_hashes.includes(await digestStringAsync(CryptoDigestAlgorithm.SHA256, p.email))) found.push(listed(s, p));
    }
    return found;
  },
  social_league_join: (db) => {
    const me = member(db);
    if (runDays(me) < RUNS_TO_UNLOCK) refuse('league_locked');
    me.social.league = { rank: 0, last: null, ...me.social.league, active: true, week: mondayOf(todayISO()) };
  },
  social_league_leave: (db) => {
    const { league } = member(db).social;
    if (league) league.active = false;
  },
  social_delete_account: (db) => {
    const me = account(db);
    delete db.list[me.id];
    if (db.known === me.id) db.known = null;
  },
};

async function rpc(name: string, args: Args = {}) {
  try {
    const db = await load();
    const result = await CALLS[name](db, args);
    await save();
    // A copy, as if it came over the network, so screens never hold the stored objects.
    return { data: result === undefined ? null : JSON.parse(JSON.stringify(result)), error: null };
  } catch (e) {
    if (!(e instanceof Refusal)) throw e;
    return { data: null, error: { code: 'P0001', message: e.message } };
  }
}

export const demoClient = { auth, from, rpc, storage: { from: () => photos } } as unknown as SupabaseClient;
