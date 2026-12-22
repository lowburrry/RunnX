/**
 * Habit engine: weekly streaks, protectors, comeback weeks, XP and levels.
 * It reads each week's target from the plan, so taper and recovery weeks
 * never break a streak.
 */
import { CATALOG, UNLOCK_PATH } from './catalog';
import { addDays } from './dates';
import type { FinishedRun, Plan, PlannedWorkout, WeekResult, WeekStatus } from './types';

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

export interface XpBreakdown {
  base: number;
  rangeBonus: number;
  multiplier: number;
  capped: boolean;
  total: number;
}

/**
 * XP for a finished run. The weekly cap means extra or harder running than
 * planned earns nothing more.
 */
export function xpForRun(
  workout: PlannedWorkout | undefined,
  run: Pick<FinishedRun, 'distanceKm' | 'durationMin'>,
  streakWeeks: number,
  earnedThisWeek: number,
  weekCap: number,
): XpBreakdown {
  const base = workout ? baseXpFor(workout) : CATALOG.easy.baseXp;
  const rangeBonus = workout && inRange(workout, run) ? RANGE_BONUS : 0;
  const multiplier = streakMultiplier(streakWeeks);
  const raw = Math.round((base + rangeBonus) * multiplier);
  const room = Math.max(0, Math.round(weekCap * multiplier) - earnedThisWeek);
  const total = Math.min(raw, room);
  return { base, rangeBonus, multiplier, capped: total < raw, total };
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
    if (pausedWeeks.includes(week.index)) status = 'paused';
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
 * Applies protectors to missed weeks in order and counts the current streak.
 * Returns the results with protected weeks marked.
 */
export function computeStreak(results: WeekResult[], protectorsAvailable: number) {
  let protectors = protectorsAvailable;
  let streak = 0;
  let keptTotal = 0;
  const marked = results.map((r) => ({ ...r }));
  for (const r of marked) {
    if (r.status === 'kept') {
      streak++;
      keptTotal++;
    } else if (r.status === 'missed') {
      if (protectors > 0) {
        protectors--;
        r.status = 'protected';
      } else streak = 0;
    }
  }
  return { streak, keptTotal, protectorsLeft: protectors, results: marked };
}

export function protectorsEarned(keptTotal: number): number {
  return Math.min(MAX_PROTECTORS, Math.floor(keptTotal / PROTECTOR_EVERY));
}

/** Beginner path stage reached, given level and kept weeks. */
export function unlockedStage(level: number, keptWeeks: number): number {
  let stage = 0;
  for (const s of UNLOCK_PATH) if (level >= s.level && keptWeeks >= s.keptWeeks) stage = s.stage;
  return stage;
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
