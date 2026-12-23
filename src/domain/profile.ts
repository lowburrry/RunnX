/**
 * What a runner's profile can show, and to whom. The server applies the same
 * rules for everyone else (social.items in supabase/migrations); this copy is
 * for the runner's own profile and its preview.
 */
import type { FinishedRun, Goal, Plan, PlannedWorkout, WeekResult } from './types';

export type Audience = 'everyone' | 'friends' | 'me';
export type ShareItem = 'streak' | 'level' | 'rank' | 'achievements' | 'pbs' | 'totalKm' | 'weeklyKm' | 'plan' | 'races';
export type Sharing = Record<ShareItem, Audience>;

export const STARTING_SHARING: Sharing = {
  streak: 'everyone',
  level: 'everyone',
  rank: 'everyone',
  achievements: 'everyone',
  pbs: 'me',
  totalKm: 'me',
  weeklyKm: 'me',
  plan: 'me',
  races: 'me',
};

export const SHARE_ITEMS: { id: ShareItem; title: string; sub: string; icon: string }[] = [
  { id: 'streak', title: 'Streak', sub: 'Weeks in a row, and weeks kept', icon: 'flame' },
  { id: 'level', title: 'Level', sub: 'From your XP', icon: 'star' },
  { id: 'rank', title: 'League rank', sub: 'Once you’ve joined the league', icon: 'ribbon' },
  { id: 'achievements', title: 'Achievements', sub: 'The badges you’ve earned', icon: 'trophy' },
  { id: 'pbs', title: 'Personal bests', sub: 'Your best time at each distance', icon: 'stopwatch' },
  { id: 'totalKm', title: 'Total distance', sub: 'Every km so far', icon: 'map' },
  { id: 'weeklyKm', title: 'Weekly distance', sub: 'Your average over the last four weeks', icon: 'stats-chart' },
  { id: 'plan', title: 'Training plan', sub: 'This week’s kinds of runs, never the days', icon: 'calendar' },
  { id: 'races', title: 'Races done', sub: 'Distance, time and month', icon: 'medal' },
];

export interface Marks {
  ran: boolean;
  /** Highest milestone reached, in weeks kept and in weeks in a row. */
  kept: number;
  best: number;
  comeback: boolean;
}

export interface ProfileItems {
  streak?: number;
  kept?: number;
  level?: number;
  rank?: number;
  achievements?: Marks;
  pbs?: { km: number; sec: number }[];
  totalKm?: number;
  weeklyKm?: number;
  plan?: {
    race: string | null;
    week: number;
    weeks: number;
    runs: { type: PlannedWorkout['type']; min: number; max: number; unit: 'km' | 'min' }[];
  };
  races?: { km: number; sec: number; month: string }[];
}

const KEPT_STEPS = [4, 12, 26, 52];
const STREAK_STEPS = [4, 8, 12, 26];
const PB_KM = [1.609, 5, 10, 21.0975, 42.195];

const stepDown = (value: number, steps: number[]) => steps.filter((s) => s <= value).at(-1) ?? 0;
const round1 = (n: number) => Math.round(n * 10) / 10;

export interface Badge {
  id: string;
  title: string;
  how: string;
  icon: string;
  color: string;
  earned: boolean;
}

export function badges(m: Marks): Badge[] {
  return [
    { id: 'ran', title: 'First steps', how: 'Finish your first run', icon: 'footsteps', color: '#2B965A', earned: m.ran },
    ...STREAK_STEPS.map((n) => ({ id: `streak-${n}`, title: `${n} in a row`, how: `Keep ${n} weeks in a row`, icon: 'flame', color: '#F08A12', earned: m.best >= n })),
    ...KEPT_STEPS.map((n) => ({ id: `kept-${n}`, title: `${n} weeks`, how: `Keep ${n} weeks in total. A break never wipes these out`, icon: 'calendar', color: '#3069BF', earned: m.kept >= n })),
    { id: 'comeback', title: 'Comeback', how: 'Keep a week after missing one', icon: 'refresh', color: '#5A4BB5', earned: m.comeback },
  ];
}

export const distanceName = (km: number) =>
  Math.abs(km - 1.609) < 0.01 ? 'Mile' : Math.abs(km - 21.0975) < 0.6 ? 'Half marathon' : Math.abs(km - 42.195) < 1 ? 'Marathon' : Math.abs(km - 5) < 0.25 ? '5K' : Math.abs(km - 10) < 0.4 ? '10K' : `${round1(km)} km`;

export function myItems(input: {
  runs: FinishedRun[];
  plan: Plan | null;
  goal: Goal;
  results: WeekResult[];
  current?: WeekResult;
  streak: number;
  kept: number;
  level: number;
  rank?: number;
}): ProfileItems {
  const { runs, plan, goal, results, current } = input;
  let row = 0;
  let best = 0;
  let missed = false;
  let comeback = false;
  let keptBefore = false;
  for (const r of results) {
    if (r.status === 'kept') {
      row++;
      best = Math.max(best, row);
      comeback ||= missed;
      keptBefore = true;
    } else if (r.status === 'missed') {
      missed ||= keptBefore;
      row = 0;
    }
  }
  const finished = results.filter((r) => current && r.week.startDate < current.week.startDate).slice(-4);
  const pbs = PB_KM.flatMap((km) => {
    const times = runs.filter((r) => r.distanceKm >= km * 0.99 && r.distanceKm <= km * 1.08 && r.durationMin > 0).map((r) => (r.durationMin * 60 * km) / r.distanceKm);
    return times.length ? [{ km, sec: Math.round(Math.min(...times)) }] : [];
  });
  const start = plan?.blockStart ?? 0;
  return {
    streak: input.streak,
    kept: input.kept,
    level: input.level,
    rank: input.rank,
    achievements: { ran: runs.length > 0, kept: stepDown(input.kept, KEPT_STEPS), best: stepDown(best, STREAK_STEPS), comeback },
    pbs,
    totalKm: round1(runs.reduce((s, r) => s + r.distanceKm, 0)),
    weeklyKm: finished.length ? round1(finished.reduce((s, r) => s + r.distanceKm, 0) / finished.length) : undefined,
    plan: plan && current
      ? {
          race: goal.race?.distance ?? null,
          week: current.week.index - start + 1,
          weeks: plan.weeks.length - start,
          runs: plan.workouts
            .filter((w) => w.weekIndex === current.week.index)
            .map((w) => ({ type: w.type, min: w.range.min, max: w.range.max, unit: w.range.unit }))
            .sort((a, b) => a.type.localeCompare(b.type) || a.min - b.min),
        }
      : undefined,
    races: runs
      .filter((r) => r.isRace)
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((r) => ({ km: r.distanceKm, sec: Math.round(r.durationMin * 60), month: r.date.slice(0, 7) })),
  };
}

/** The part of a profile that friends, or everyone, would get. */
export function itemsFor(items: ProfileItems, sharing: Sharing, viewer: 'friend' | 'anyone', { hidden, teen }: { hidden: boolean; teen: boolean }): ProfileItems {
  if (hidden && viewer === 'anyone') return {};
  const open = (id: ShareItem) => (sharing[id] === 'everyone' && !(teen && viewer === 'anyone')) || (sharing[id] === 'friends' && viewer === 'friend');
  const shown = Object.fromEntries(SHARE_ITEMS.filter(({ id }) => open(id) && items[id] !== undefined).map(({ id }) => [id, items[id]])) as ProfileItems;
  return shown.streak === undefined ? shown : { ...shown, kept: items.kept };
}
