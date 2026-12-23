/**
 * Hard days in a row, read from the runs people actually did. The plan is
 * checked by code A3 in guardrails.ts; this also covers runs nobody planned.
 */
import { addDays, prettyDate } from './dates';
import { isHard } from './guardrails';
import type { FinishedRun, Plan, PlannedWorkout, WorkoutType } from './types';

/** What kind of run it was. Runs from before the app asked fall back on the workout they completed. */
export const kindOf = (run: FinishedRun, plan: Plan | null): WorkoutType | undefined => run.kind ?? plan?.workouts.find((w) => w.id === run.plannedWorkoutId)?.type;

/** Races and hard kinds of run. When the kind is unknown, the effort rating decides. */
export function isHardRun(run: FinishedRun, plan: Plan | null): boolean {
  if (run.isRace) return true;
  const kind = kindOf(run, plan);
  return kind ? kind === 'timetrial' || isHard({ type: kind }) : (run.effort ?? 0) >= 4;
}

/** The hard run on the day before, if there was one. */
export const hardRunBefore = (date: string, runs: FinishedRun[], plan: Plan | null) => runs.find((r) => r.date === addDays(date, -1) && isHardRun(r, plan));

/** A hard run on either side of a date. Both sides, so the order runs are logged in makes no difference. */
export const hardRunBeside = (date: string, runs: FinishedRun[], plan: Plan | null) =>
  hardRunBefore(date, runs, plan) ?? runs.find((r) => r.date === addDays(date, 1) && isHardRun(r, plan));

export interface HardClash {
  run: FinishedRun;
  /** The hard workout planned for the day after it. */
  workout: PlannedWorkout;
}

/** The hard run right before a hard workout that is still to do. */
export function clashFor(workout: PlannedWorkout, runs: FinishedRun[], plan: Plan | null): HardClash | undefined {
  if (workout.finishedRunId || !isHard(workout)) return undefined;
  const run = hardRunBefore(workout.date, runs, plan);
  return run && { run, workout };
}

/** The next clash a runner can still do something about: today's workout, or tomorrow's. */
export function upcomingClash(runs: FinishedRun[], plan: Plan | null, today: string): HardClash | undefined {
  for (const w of plan?.workouts ?? []) {
    const clash = w.date === today || w.date === addDays(today, 1) ? clashFor(w, runs, plan) : undefined;
    if (clash) return clash;
  }
}

/** Why a hard workout can't move to a day, because of runs already done. */
export function hardRunInTheWay(workout: PlannedWorkout, date: string, runs: FinishedRun[], plan: Plan | null): string | undefined {
  if (!isHard(workout)) return undefined;
  const run = hardRunBefore(date, runs, plan) ?? runs.find((r) => r.date === date && isHardRun(r, plan));
  return run && `You ran hard on ${prettyDate(run.date)}. Leave at least one easy or rest day before the next hard one.`;
}
