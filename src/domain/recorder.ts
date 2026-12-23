/**
 * The run being recorded: which step the runner is on, when steps change, and
 * what gets saved at the end. Pure logic on top of the GPS tracker.
 */
import { trainingPaces, type AbilityProfile, type PaceRange } from './abilityEngine';
import { parseDuration, RACE_KM } from './raceReview';
import { clockAt, clockOf, distAt, elevationOf, fullTrack, movingAt, activeAt, splitsOf, type TrackPoint, type Tracker } from './runMath';
import type { Goal, Range, RunSplit, StepResult, WorkoutStep, WorkoutType } from './types';

export interface RunSetup {
  workoutId?: string;
  showUp?: boolean;
  free?: boolean;
  isRace?: boolean;
  type: WorkoutType;
  title: string;
  range?: Range;
  /** In the order they are run, without repeats. */
  steps: WorkoutStep[];
}

export interface Cue {
  n: number;
  kind: 'step' | 'range' | 'done';
  title: string;
  text: string;
}

export interface LiveRun extends RunSetup {
  id: string;
  startedAt: number;
  gps: boolean;
  tracker: Tracker;
  /** Run clock at the start of each step so far. */
  marks: number[];
  cue?: Cue;
  goalReached?: boolean;
  savedAt: number;
  /** Picked up again after the app was closed for a while. */
  recovered?: boolean;
}

/** free: just the numbers. range: easy and long runs. steps: structured workouts. race: the timed effort itself. */
export type RunLayout = 'free' | 'range' | 'steps' | 'race';

/** The step of a time trial that is timed: the longest hard one. */
export function raceStep(run: RunSetup): number {
  if (run.type !== 'timetrial') return -1;
  const km = run.steps.map((s) => (s.kind === 'run' ? stepMetres(s) ?? 0 : 0));
  return km.indexOf(Math.max(...km));
}

export function layoutOf(run: RunSetup, step = 0): RunLayout {
  if (run.free || run.showUp || run.type === 'showup') return 'free';
  if (run.type === 'timetrial' && raceStep(run) === step) return 'race';
  return run.steps.length > 1 ? 'steps' : 'range';
}

/** Standing at a crossing shouldn't count against an easy run. In workouts and races the clock keeps going. */
export const autoPauses = (run: RunSetup) => run.steps.length <= 1 && run.type !== 'timetrial';

export const stepMetres = (s: WorkoutStep) => (s.unit === 'km' ? s.value * 1000 : s.unit === 'm' ? s.value : null);
export const stepMs = (s: WorkoutStep) => (s.unit === 'min' ? s.value * 60000 : s.unit === 's' ? s.value * 1000 : null);

export function amountText(s: WorkoutStep): string {
  return s.unit === 's' ? `${s.value} sec` : `${s.value} ${s.unit}`;
}

export const KIND_LABEL: Record<WorkoutStep['kind'], string> = { warmup: 'Warm-up', run: 'Run', recover: 'Recover', cooldown: 'Cool-down', walk: 'Walk' };

const sameStep = (a: WorkoutStep, b: WorkoutStep) => a.kind === b.kind && a.label === b.label && a.value === b.value && a.unit === b.unit;

/** "Rep 3 of 8" for repeated efforts, and for the recovery that follows each one. */
export function repOf(steps: WorkoutStep[], i: number): { rep: number; of: number } | null {
  const work = steps[i].kind === 'run' ? i : steps[i - 1]?.kind === 'run' && (steps[i].kind === 'recover' || steps[i].kind === 'walk') ? i - 1 : -1;
  if (work < 0) return null;
  const same = steps.flatMap((s, k) => (sameStep(s, steps[work]) ? [k] : []));
  return same.length > 1 ? { rep: same.indexOf(work) + 1, of: same.length } : null;
}

export interface StepProgress {
  index: number;
  /** 0 to 1. */
  share: number;
  ms: number;
  metres: number;
  /** What is left, in the unit the step asks for. */
  leftMs: number | null;
  leftMetres: number | null;
  done: boolean;
}

export function stepProgress(run: LiveRun, track: TrackPoint[], now: number): StepProgress {
  const index = run.marks.length - 1;
  const step = run.steps[index];
  const from = run.marks[index];
  const ms = Math.max(0, clockAt(run.tracker, now) - from);
  const metres = Math.max(0, run.tracker.dist - distAt(track, from));
  const goalMs = stepMs(step);
  const goalM = stepMetres(step);
  const share = goalMs ? ms / goalMs : metres / goalM!;
  return {
    index,
    share: Math.min(1, share),
    ms,
    metres,
    leftMs: goalMs && Math.max(0, goalMs - ms),
    leftMetres: goalM && Math.max(0, goalM - metres),
    done: share >= 1,
  };
}

function cueFor(run: LiveRun, i: number): Cue {
  const s = run.steps[i];
  const rep = s.kind === 'run' ? repOf(run.steps, i) : null;
  return { n: (run.cue?.n ?? 0) + 1, kind: 'step', title: rep ? `${KIND_LABEL[s.kind]} ${rep.rep} of ${rep.of}` : KIND_LABEL[s.kind], text: `${s.label} · ${amountText(s)}` };
}

/**
 * Moves on to later steps once time or distance says so, several at once when
 * the app was asleep. Returns true when something changed.
 */
export function advance(run: LiveRun, now: number): boolean {
  const before = run.marks.length;
  const clock = clockAt(run.tracker, now);
  const track = fullTrack(run.tracker, now);
  while (run.marks.length < run.steps.length) {
    const i = run.marks.length - 1;
    const ms = stepMs(run.steps[i]);
    if (ms !== null) {
      if (clock < run.marks[i] + ms) break;
      run.marks.push(run.marks[i] + ms);
    } else {
      const goal = distAt(track, run.marks[i]) + stepMetres(run.steps[i])!;
      if (!track.length || run.tracker.dist < goal) break;
      run.marks.push(clockOf(track, goal));
    }
  }
  if (run.marks.length > before) {
    run.cue = cueFor(run, run.marks.length - 1);
    return true;
  }
  if (run.goalReached || run.free) return false;
  if (run.steps.length > 1 || run.showUp) {
    if (run.marks.length < run.steps.length || !stepProgress(run, track, now).done) return false;
    run.cue = { n: (run.cue?.n ?? 0) + 1, kind: 'done', title: run.showUp ? 'You showed up!' : 'Workout complete!', text: 'Finish here, or keep going if you like.' };
  } else {
    if (!run.range || rangeValue(run, now) < run.range.min) return false;
    run.cue = { n: (run.cue?.n ?? 0) + 1, kind: 'range', title: 'You’re in your range', text: 'Stop any time from here and it’s a full run.' };
  }
  run.goalReached = true;
  return true;
}

export function skipStep(run: LiveRun, now: number) {
  if (run.marks.length >= run.steps.length) return;
  run.marks.push(clockAt(run.tracker, now));
  run.cue = cueFor(run, run.marks.length - 1);
}

/** Progress in the unit the plan uses. The plan counts total time, so standing still doesn't matter here. */
export const rangeValue = (run: LiveRun, now: number) => (run.range?.unit === 'min' ? activeAt(run.tracker, now) / 60000 : run.tracker.dist / 1000);

/** What to aim for in a step, when RunnX knows the runner well enough to say. */
export function paceTarget(step: WorkoutStep, type: WorkoutType, profile: AbilityProfile | null, goal: Goal): PaceRange | null {
  if (step.kind === 'walk' || step.kind === 'recover' || type === 'hills') return null;
  if ((type === 'racepace' || type === 'longpace' || type === 'timetrial') && step.intensity >= 4 && goal.race?.targetTime) {
    const sec = parseDuration(goal.race.targetTime);
    if (sec) {
      const pace = Math.round(sec / RACE_KM[goal.race.distance]);
      return { min: pace - 3, max: pace + 3 };
    }
  }
  if (!profile?.vdot) return null;
  if (step.intensity <= 2) return profile.easyPaceSecPerKm;
  const paces = trainingPaces(profile.vdot);
  if (type === 'timetrial' || type === 'strides') return null;
  return step.intensity === 3 ? { min: paces.threshold.max, max: paces.marathon.max } : step.intensity === 4 ? paces.threshold : paces.interval;
}

export interface RunSummary {
  distanceKm: number;
  durationMin: number;
  movingMin: number;
  splits?: RunSplit[];
  steps?: StepResult[];
  elevationGainM?: number;
  elevationLossM?: number;
}

/** The numbers to save. The run should be paused first, so the clock has stopped. */
export function summarise(run: LiveRun, now: number): RunSummary {
  const t = run.tracker;
  const track = fullTrack(t, now);
  const clock = clockAt(t, now);
  const elevation = elevationOf(t);
  const splits = splitsOf(track, !!elevation);
  return {
    distanceKm: Math.round(t.dist / 10) / 100,
    durationMin: Math.max(0.1, Math.round(activeAt(t, now) / 600) / 100),
    movingMin: Math.round(movingAt(t, now) / 600) / 100,
    splits: splits.length ? splits : undefined,
    steps:
      run.steps.length > 1
        ? run.marks.map((from, i) => {
            const to = run.marks[i + 1] ?? clock;
            const { label, kind, intensity } = run.steps[i];
            return { label, kind, intensity, sec: Math.round((to - from) / 1000), distanceKm: Math.round((distAt(track, to) - distAt(track, from)) / 10) / 100 };
          })
        : undefined,
    elevationGainM: elevation?.gain,
    elevationLossM: elevation?.loss,
  };
}
