/**
 * The running algorithm: decides which kinds of runs are recommended for a runner yet.
 * It reads real runs and kept weeks only, never XP. Nothing is locked for
 * good: a runner can open any stage early after reading why it can wait.
 *
 * Two routes lead to the same place. The normal path follows kept weeks. The
 * fast track has no weeks to wait: one timed effort, two easy runs that agree
 * with it, and no pain.
 */
import { cleanRuns, isTimedEffort, oddRuns, steadyVdot, timedPart, timedVdot, toSample, vdotFromRace, MIN_TIMED_KM, type RunSample } from './abilityEngine';
import { UNLOCK_PATH } from './catalog';
import { daysBetween } from './dates';
import type { FinishedRun, Plan, Runner } from './types';

export interface CompassInput {
  runner: Runner;
  level: number;
  keptWeeks: number;
  runs: FinishedRun[];
  today: string;
  /** Tells a planned time trial from a free run. Without it, ratings and steps decide. */
  plan?: Plan | null;
}

export interface CompassStage {
  /** Highest stage open to the runner, from any route. */
  stage: number;
  /** Highest stage RunnX recommends, before anything the runner opened themselves. */
  recommended: number;
  /** The runner proved their speed, so everything is recommended. */
  fastTrack: boolean;
  /** How close the fast track is. Only for runners on the beginner path. */
  track?: FastTrack;
}

export interface FastTrackStep {
  id: 'timed' | 'easy' | 'pain';
  done: boolean;
  have: number;
  need: number;
}

export interface FastTrack {
  done: boolean;
  steps: FastTrackStep[];
  /** Best timed effort so far, whether or not it reaches the line. */
  best?: { date: string; distanceKm: number; durationMin: number };
  /** Runs left out because they didn't look like running. */
  leftOut: number;
}

export const TOP_STAGE = UNLOCK_PATH.length - 1;

/** The timed effort that opens everything: 5 km in 28:00, or the same at another distance. */
const FAST_LINE = vdotFromRace(5, 28 * 60);
export const EASY_RUNS_NEEDED = 2;
/** Easy runs agree when they hint at 75% or more of the timed effort. */
const AGREE = 0.75;
/** A course dropping more than this many metres per km proves nothing. */
const MAX_DROP_PER_KM = 10;

export function fastTrack(runs: RunSample[], today: string, inPain: boolean): FastTrack {
  const odd = oddRuns(runs, today);
  const real = cleanRuns(runs, today).filter((r) => !odd.has(r));
  const timed = real
    .filter((r) => isTimedEffort(r) && timedPart(r).distanceKm >= MIN_TIMED_KM && (r.netDownhillM ?? 0) <= r.distanceKm * MAX_DROP_PER_KM)
    .map((run) => ({ run, vdot: timedVdot(run) }))
    .sort((a, b) => b.vdot - a.vdot);
  const easy = real.filter((r) => r.effort !== undefined && r.effort <= 2).map((run) => ({ run, vdot: steadyVdot(run) ?? 0 }));
  const agreeing = (vdot: number, date?: string) => easy.filter((e) => e.vdot >= vdot * AGREE && (!date || Math.abs(daysBetween(date, e.run.date)) <= 60)).length;

  const fast = timed.filter((t) => t.vdot >= FAST_LINE);
  const matches = fast.length ? Math.max(...fast.map((t) => agreeing(t.vdot, t.run.date))) : agreeing(FAST_LINE);
  const steps: FastTrackStep[] = [
    { id: 'timed', have: Math.min(1, fast.length), need: 1, done: fast.length > 0 },
    { id: 'easy', have: Math.min(EASY_RUNS_NEEDED, matches), need: EASY_RUNS_NEEDED, done: matches >= EASY_RUNS_NEEDED },
    { id: 'pain', have: inPain ? 0 : 1, need: 1, done: !inPain },
  ];
  const best = timed[0];
  return { done: steps.every((s) => s.done), steps, best: best && { date: best.run.date, ...timedPart(best.run) }, leftOut: odd.size };
}

export function compassStage({ runner, level, keptWeeks, runs, today, plan }: CompassInput): CompassStage {
  if (!(runner.onBeginnerPath ?? runner.mode === 'beginner')) return { stage: TOP_STAGE, recommended: TOP_STAGE, fastTrack: false };
  const track = fastTrack(runs.map((r) => toSample(r, plan?.workouts.find((w) => w.id === r.plannedWorkoutId)?.type)), today, runner.injuryPaused);
  let recommended = track.done ? TOP_STAGE : 0;
  for (const s of UNLOCK_PATH) if (level >= s.level && keptWeeks >= s.keptWeeks) recommended = Math.max(recommended, s.stage);
  return { stage: Math.max(recommended, runner.openedStage ?? 0), recommended, fastTrack: track.done, track };
}
