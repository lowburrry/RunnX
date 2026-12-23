/** The made-up runners in the demo. Their weeks move along with the real weekday. */
import { riegelPredict } from '@/domain/abilityEngine';
import { weekday } from '@/domain/dates';
import { STARTING_SHARING, type ProfileItems, type Sharing } from '@/domain/profile';
import type { NudgeId } from '@/data/social';
import type { RaceDistance, WorkoutType } from '@/domain/types';

export interface SamplePerson {
  id: string;
  name: string;
  username: string;
  color: string;
  email?: string;
  private?: boolean;
  /** Private runners who can only be added with their invite. */
  inviteOnly?: boolean;
  /** Follows back as soon as you follow them. */
  followsBack?: boolean;
  /** Days of the week they run, 0 = Monday. Their weekly goal is this many runs. */
  days: number[];
  /** Runs they miss each week, from the end. */
  misses?: number;
  streak: number;
  kept: number;
  /** Weeks kept out of the last four. */
  kept4: number;
  level: number;
  rank: number;
  fiveKSec: number;
  weeklyKm: number;
  race?: RaceDistance;
  show?: Partial<Sharing>;
  joinedMonthsAgo: number;
  following: number;
  followers: number;
  /** Friends you have in common. */
  mutual?: number;
}

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const SAMPLE_ME = id(1);

export const PEOPLE: SamplePerson[] = [
  { id: id(11), name: 'Priya Nair', username: 'priya.runs', color: '#AF3468', email: 'priya@example.com', followsBack: true, days: [1, 3, 6], streak: 14, kept: 31, kept4: 4, level: 9, rank: 2, fiveKSec: 1590, weeklyKm: 21.4, race: '10k', show: { pbs: 'friends', weeklyKm: 'friends', plan: 'friends', races: 'everyone' }, joinedMonthsAgo: 9, following: 18, followers: 24 },
  { id: id(12), name: 'Marcus Lee', username: 'marcuslee', color: '#3069BF', followsBack: true, days: [0, 2, 3, 5, 6], streak: 7, kept: 40, kept4: 4, level: 11, rank: 3, fiveKSec: 1265, weeklyKm: 46.2, race: 'marathon', show: { pbs: 'everyone', totalKm: 'everyone', weeklyKm: 'everyone', plan: 'friends', races: 'everyone' }, joinedMonthsAgo: 12, following: 52, followers: 87 },
  { id: id(13), name: 'Hannah Koh', username: 'hannah.k', color: '#2B965A', followsBack: true, days: [2, 5], streak: 5, kept: 9, kept4: 4, level: 4, rank: 1, fiveKSec: 2010, weeklyKm: 9.1, show: { totalKm: 'friends' }, joinedMonthsAgo: 3, following: 7, followers: 6 },
  { id: id(14), name: 'Tom Becker', username: 'tombecker', color: '#1F8A85', followsBack: true, days: [0, 2, 4, 6], misses: 2, streak: 0, kept: 12, kept4: 2, level: 6, rank: 1, fiveKSec: 1705, weeklyKm: 18.3, race: 'half', show: { pbs: 'friends', races: 'friends' }, joinedMonthsAgo: 6, following: 14, followers: 11 },
  { id: id(15), name: 'Daniel Ong', username: 'dan.ong', color: '#C67A10', followsBack: true, days: [1, 4, 6], streak: 3, kept: 8, kept4: 3, level: 4, rank: 1, fiveKSec: 1822, weeklyKm: 15.6, joinedMonthsAgo: 4, following: 9, followers: 5 },
  { id: id(16), name: 'Wei Jie Lim', username: 'weijie', color: '#5A4BB5', followsBack: true, days: [1, 3, 5, 6], streak: 9, kept: 17, kept4: 4, level: 7, rank: 2, fiveKSec: 1480, weeklyKm: 27.8, race: 'half', show: { pbs: 'everyone', races: 'everyone' }, joinedMonthsAgo: 5, following: 21, followers: 19, mutual: 1 },
  { id: id(17), name: 'Sofia Lindqvist', username: 'sofia.l', color: '#CF5B14', followsBack: true, days: [0, 3, 5], streak: 12, kept: 20, kept4: 4, level: 8, rank: 2, fiveKSec: 1540, weeklyKm: 24.9, race: '10k', show: { pbs: 'everyone', weeklyKm: 'friends' }, joinedMonthsAgo: 7, following: 30, followers: 34, mutual: 3 },
  { id: id(18), name: 'Arjun Mehta', username: 'arjun_m', color: '#3069BF', days: [1, 2, 4, 6], streak: 4, kept: 15, kept4: 4, level: 6, rank: 2, fiveKSec: 1395, weeklyKm: 33.5, race: 'half', show: { pbs: 'everyone', races: 'everyone' }, joinedMonthsAgo: 8, following: 41, followers: 38, mutual: 2 },
  { id: id(19), name: 'Grace Tan', username: 'gracetan', color: '#2B965A', email: 'grace@example.com', followsBack: true, days: [2, 4, 6], streak: 6, kept: 11, kept4: 4, level: 5, rank: 1, fiveKSec: 1895, weeklyKm: 16.2, show: { races: 'everyone' }, joinedMonthsAgo: 4, following: 12, followers: 15 },
  { id: id(20), name: 'Ben Carter', username: 'bencarter', color: '#AF3468', email: 'ben@example.com', days: [0, 2, 5], streak: 2, kept: 6, kept4: 3, level: 3, rank: 0, fiveKSec: 1960, weeklyKm: 12.7, joinedMonthsAgo: 2, following: 6, followers: 3 },
  { id: id(21), name: 'Elena Marsh', username: 'elenamarsh', color: '#1F8A85', days: [0, 1, 3, 4, 6], streak: 38, kept: 61, kept4: 4, level: 16, rank: 5, fiveKSec: 1098, weeklyKm: 62.4, race: 'marathon', show: { pbs: 'everyone', totalKm: 'everyone', weeklyKm: 'everyone', races: 'everyone' }, joinedMonthsAgo: 15, following: 64, followers: 412 },
  { id: id(22), name: 'Nadia Rahman', username: 'nadia.r', color: '#5A4BB5', private: true, days: [1, 3, 6], streak: 8, kept: 13, kept4: 4, level: 6, rank: 2, fiveKSec: 1760, weeklyKm: 19.5, show: { pbs: 'friends', plan: 'friends' }, joinedMonthsAgo: 5, following: 10, followers: 9 },
  { id: id(23), name: 'Kenji Sato', username: 'kenji.s', color: '#C67A10', days: [2, 3, 5, 6], misses: 1, streak: 1, kept: 19, kept4: 3, level: 7, rank: 2, fiveKSec: 1512, weeklyKm: 25.1, race: '10k', show: { pbs: 'everyone' }, joinedMonthsAgo: 8, following: 16, followers: 22 },
  { id: id(24), name: 'Olivia Brandt', username: 'oliviab', color: '#CF5B14', private: true, inviteOnly: true, days: [0, 4], streak: 3, kept: 5, kept4: 3, level: 3, rank: 2, fiveKSec: 2100, weeklyKm: 8.4, joinedMonthsAgo: 2, following: 4, followers: 4 },
  { id: id(25), name: 'Sam Turner', username: 'samturner', color: '#3069BF', days: [1, 3, 4, 6], misses: 2, streak: 0, kept: 7, kept4: 1, level: 4, rank: 2, fiveKSec: 1688, weeklyKm: 14.8, joinedMonthsAgo: 4, following: 8, followers: 8 },
  { id: id(26), name: 'Speedy Gains', username: 'speedygains', color: '#2B965A', days: [0, 1, 2, 3, 4, 5], streak: 1, kept: 1, kept4: 1, level: 2, rank: 0, fiveKSec: 780, weeklyKm: 99, joinedMonthsAgo: 1, following: 900, followers: 3 },
];

const person = (username: string) => PEOPLE.find((p) => p.username === username)!;
export const personById = (personId: string) => PEOPLE.find((p) => p.id === personId);

/** Who the sample runner already knows. The number is weeks kept together. */
export const FRIENDS: [string, number][] = [['priya.runs', 9], ['marcuslee', 6], ['hannah.k', 4], ['tombecker', 0]].map(([u, n]) => [person(u as string).id, n as number]);
export const ONLY_FOLLOWING = [person('elenamarsh').id];
export const ONLY_FOLLOWERS = [person('weijie').id];
export const REQUESTS = [person('dan.ong').id];
export const BLOCKED = [person('speedygains').id];
export const NUDGES_IN: { id: string; message: NudgeId }[] = [
  { id: person('priya.runs').id, message: 'proud' },
  { id: person('hannah.k').id, message: 'cheer' },
];
/** Someone new also gets a follower to say hello to. */
export const HELLO = [person('sofia.l').id];
export const PACK = ['priya.runs', 'weijie', 'sofia.l', 'arjun_m', 'nadia.r', 'kenji.s', 'oliviab', 'samturner'].map((u) => person(u).id);

/** An invite from Grace that is waiting to be answered. */
export const INVITE = { code: 'de0000000019', from: person('gracetan').id };
/** The demo's address book. Real contacts are never read. */
export const ADDRESS_BOOK = ['priya@example.com', 'grace@example.com', 'ben@example.com', 'dentist@example.com', 'landlord@example.com'];

/** Runs done so far this week, or in a whole week when no date is given. */
export function doneBy(p: SamplePerson, today?: string): number {
  const ran = p.days.slice(0, p.days.length - (p.misses ?? 0));
  return today ? ran.filter((d) => d < weekday(today) || (d === weekday(today) && new Date().getHours() >= 12)).length : ran.length;
}

export const sharingOf = (p: SamplePerson): Sharing => ({ ...STARTING_SHARING, ...p.show });

const PLANS: Record<number, WorkoutType[]> = { 2: ['easy', 'long'], 3: ['easy', 'tempo', 'long'], 4: ['easy', 'threshold', 'easy', 'long'], 5: ['easy', 'intervals', 'easy', 'tempo', 'long'], 6: ['easy', 'easy', 'easy', 'easy', 'easy', 'long'] };
const BLOCK_WEEKS: Record<RaceDistance, number> = { '5k': 8, '10k': 10, half: 12, marathon: 18 };

/** Everything they could show, before their own choices are applied. */
export function factsOf(p: SamplePerson, today: string): ProfileItems {
  const month = (ago: number) => {
    const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - ago, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };
  const time = (km: number) => riegelPredict(5, p.fiveKSec, km);
  const easy = Math.round((p.weeklyKm / (p.days.length + 1)) * 2) / 2;
  const step = (n: number, steps: number[]) => steps.filter((s) => s <= n).at(-1) ?? 0;
  return {
    streak: p.streak,
    kept: p.kept,
    level: p.level,
    rank: p.rank,
    achievements: { ran: true, kept: step(p.kept, [4, 12, 26, 52]), best: step(p.streak, [4, 8, 12, 26]), comeback: p.kept > p.streak },
    pbs: [5, 10, ...(p.weeklyKm > 25 ? [21.0975] : [])].map((km) => ({ km, sec: time(km) })),
    totalKm: Math.round(p.weeklyKm * p.kept),
    weeklyKm: p.weeklyKm,
    plan: {
      race: p.race ?? null,
      week: p.race ? 4 : p.kept + 1,
      weeks: p.race ? BLOCK_WEEKS[p.race] : p.kept + 8,
      runs: PLANS[p.days.length].map((type) => ({ type, min: type === 'long' ? easy * 2 - 1 : easy, max: type === 'long' ? easy * 2 + 1 : easy + 1, unit: 'km' as const })),
    },
    races: p.kept > 10 ? [{ km: 10, sec: time(10), month: month(1) }, { km: 5, sec: p.fiveKSec, month: month(3) }] : [{ km: 5, sec: p.fiveKSec, month: month(2) }],
  };
}
