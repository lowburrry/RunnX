/**
 * Habit engine: weekly streaks, protectors, comeback weeks, XP and levels.
 * It reads each week's target from the plan, so taper and recovery weeks
 * never break a streak.
 */
import { CATALOG } from './catalog';
import { addDays } from './dates';
import type { FinishedRun, Goal, Plan, PlannedWorkout, TimeSlot, WeekResult, WeekStatus } from './types';

export const RANGE_BONUS = 5;
export const PROTECTOR_EVERY = 4;
export const MAX_PROTECTORS = 2;

/** Streak multiplier: +10% for every 4 weeks kept, up to +50%. */
export function streakMultiplier(streakWeeks: number): number {
  return 1 + Math.min(0.5, Math.floor(streakWeeks / 4) * 0.1);
}

export function inRange(w: PlannedWorkout, run: Pick<FinishedRun, 'distanceKm' | 'durationMin'>): boolean {
  const v = w.range.unit === 'km' ? run.distanceKm : run.durationMin;
  return v >= w.range.min * 0.95 && v <= w.range.max * 1.05;
}

/** Base XP for a session: harder workout variants are worth more. */
export function baseXpFor(w: Pick<PlannedWorkout, 'type' | 'xpMultiplier'>): number {
  return Math.round(CATALOG[w.type].baseXp * (w.xpMultiplier ?? 1));
}

/** The most a planned workout can earn. The week's cap is the sum of these. */
export function maxXpFor(w: PlannedWorkout): number {
  return baseXpFor(w) + RANGE_BONUS;
}

/** How much of a planned run was done: 1 from the bottom of its range up. */
export function completionOf(w: Pick<PlannedWorkout, 'type' | 'range'> | undefined, run: Pick<FinishedRun, 'distanceKm' | 'durationMin'>): number {
  if (!w || w.type === 'showup' || w.range.min <= 0) return 1;
  // A run logged by time only is compared by time, at an easy 6:30 per km.
  const done = w.range.unit === 'min' ? run.durationMin : run.distanceKm || run.durationMin / 6.5;
  return done >= w.range.min * 0.95 ? 1 : Math.max(0, done / w.range.min);
}

export interface XpBreakdown {
  base: number;
  rangeBonus: number;
  /** Share of the planned run that was done, 0 to 1. A shorter run earns that share of the base XP. */
  completion: number;
  multiplier: number;
  capped: boolean;
  total: number;
}

/**
 * XP for a finished run. Stopping short of the plan earns a matching share. The weekly cap means extra or harder running than
 * planned earns nothing more.
 */
export function xpForRun(
  workout: PlannedWorkout | undefined,
  run: Pick<FinishedRun, 'distanceKm' | 'durationMin'>,
  streakWeeks: number,
  earnedThisWeek: number,
  weekCap: number,
): XpBreakdown {
  const completion = completionOf(workout, run);
  const base = Math.max(1, Math.round((workout ? baseXpFor(workout) : CATALOG.easy.baseXp) * completion));
  const rangeBonus = workout && inRange(workout, run) ? RANGE_BONUS : 0;
  const multiplier = streakMultiplier(streakWeeks);
  const raw = Math.round((base + rangeBonus) * multiplier);
  const room = Math.max(0, Math.round(weekCap * multiplier) - earnedThisWeek);
  const total = Math.min(raw, room);
  return { base, rangeBonus, completion, multiplier, capped: total < raw, total };
}

/**
 * The most a week can earn: what its planned runs are worth. With no planned
 * runs (absolute beginners) it's the weekly run count at easy-run value.
 */
export function weekCap(planned: PlannedWorkout[], targetRuns: number): number {
  const sum = planned.filter((w) => w.type !== 'timetrial').reduce((s, w) => s + maxXpFor(w), 0);
  return sum || targetRuns * (CATALOG.easy.baseXp + RANGE_BONUS);
}

/** Level n starts at 40 * n * (n - 1) / 2 XP: 0, 40, 120, 240, 400 ... */
export function levelStart(level: number): number {
  return (40 * level * (level - 1)) / 2;
}

export function levelFor(xp: number): { level: number; into: number; span: number } {
  let level = 1;
  while (xp >= levelStart(level + 1)) level++;
  const into = xp - levelStart(level);
  const span = levelStart(level + 1) - levelStart(level);
  return { level, into, span };
}

export function weekResults(plan: Plan, runs: FinishedRun[], today: string, pausedWeeks: number[] = []): WeekResult[] {
  return plan.weeks.map((week) => {
    const end = addDays(week.startDate, 6);
    const ws = plan.workouts.filter((w) => w.weekIndex === week.index);
    const wr = runs.filter((r) => r.date >= week.startDate && r.date <= end);
    const done = wr.length;
    let status: WeekStatus;
    if (pausedWeeks.includes(week.index) && done < week.targetRuns) status = 'paused';
    else if (week.startDate > today) status = 'upcoming';
    else if (done >= week.targetRuns) status = 'kept';
    else if (end >= today) status = 'in-progress';
    else status = 'missed';
    return {
      week,
      planned: ws.length,
      done,
      status,
      distanceKm: Math.round(wr.reduce((s, r) => s + r.distanceKm, 0) * 10) / 10,
      xp: wr.reduce((s, r) => s + r.xp, 0),
      xpCap: weekCap(ws, week.targetRuns),
    };
  });
}

/**
 * Walks past weeks in order: every 4 kept weeks earns a protector (2 at most
 * in stock), and a missed week uses one or ends the streak. Returns the
 * results with protected weeks marked.
 */
export function computeStreak(results: WeekResult[]) {
  let protectors = 0;
  let streak = 0;
  let keptTotal = 0;
  const marked = results.map((r) => ({ ...r }));
  for (const r of marked) {
    if (r.status === 'kept') {
      streak++;
      keptTotal++;
      if (keptTotal % PROTECTOR_EVERY === 0) protectors = Math.min(MAX_PROTECTORS, protectors + 1);
    } else if (r.status === 'missed') {
      if (protectors > 0 && streak > 0) {
        protectors--;
        r.status = 'protected';
      } else streak = 0;
    }
  }
  return { streak, keptTotal, protectorsLeft: protectors, results: marked };
}

/** The runner's usual time slot on a weekday (0 = Monday). */
export function timeFor(habit: Goal['habit'], day: number): TimeSlot {
  return habit.times?.[day] ?? habit.time;
}

/**
 * Matches a finished run to its planned session. Runs started from a planned
 * workout match directly; free runs match by date, then by nearest open
 * session in the same week.
 */
export function matchRun(plan: Plan, run: Pick<FinishedRun, 'date' | 'plannedWorkoutId'>, taken: Set<string>): PlannedWorkout | undefined {
  if (run.plannedWorkoutId) return plan.workouts.find((w) => w.id === run.plannedWorkoutId);
  const open = plan.workouts.filter((w) => !taken.has(w.id) && !w.finishedRunId);
  return open.find((w) => w.date === run.date) ?? open.find((w) => Math.abs(new Date(w.date).getTime() - new Date(run.date).getTime()) <= 3 * 86400000);
}
