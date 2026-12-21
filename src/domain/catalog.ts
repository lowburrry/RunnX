import type { Range, WorkoutStep, WorkoutType } from './types';

export interface WorkoutMeta {
  type: WorkoutType;
  label: string;
  short: string;
  color: string;
  tint: string;
  /** Ionicons glyph name */
  icon: string;
  baseXp: number;
  /** Counts as a quality (hard) session for the running rules. */
  hard: boolean;
  /** Beginner path stage that unlocks it (0 = from the start). */
  unlockStage: number;
  purpose: string;
  why: string;
}

export const CATALOG: Record<WorkoutType, WorkoutMeta> = {
  runwalk: {
    type: 'runwalk', label: 'Run / walk', short: 'Run/walk', color: '#22C55E', tint: '#E8FBEF', icon: 'walk',
    baseXp: 10, hard: false, unlockStage: 0,
    purpose: 'Build the habit. Walking breaks are part of the plan.',
    why: 'Short running spells with walks let your legs adapt without getting sore.',
  },
  easy: {
    type: 'easy', label: 'Easy run', short: 'Easy', color: '#22C55E', tint: '#E8FBEF', icon: 'leaf',
    baseXp: 10, hard: false, unlockStage: 0,
    purpose: 'Conversational pace. This is where most fitness is built.',
    why: 'Easy running grows your aerobic engine and lets you recover for the harder days.',
  },
  long: {
    type: 'long', label: 'Long run', short: 'Long', color: '#3B82F6', tint: '#EAF2FF', icon: 'trail-sign',
    baseXp: 15, hard: false, unlockStage: 0,
    purpose: 'Slow and steady. Teaches your body to keep going.',
    why: 'The long run builds endurance, and it is the run you never rush.',
  },
  strides: {
    type: 'strides', label: 'Easy + strides', short: 'Strides', color: '#A855F7', tint: '#F5EDFF', icon: 'flash',
    baseXp: 12, hard: false, unlockStage: 2,
    purpose: 'Easy running with a few short, relaxed fast bursts.',
    why: 'Strides teach good form at speed without tiring you out.',
  },
  hills: {
    type: 'hills', label: 'Hill repeats', short: 'Hills', color: '#A855F7', tint: '#F5EDFF', icon: 'trending-up',
    baseXp: 18, hard: true, unlockStage: 2,
    purpose: 'Strength in disguise. Short climbs, easy jog down.',
    why: 'Hills build leg strength and power with less pounding than flat speed work.',
  },
  tempo: {
    type: 'tempo', label: 'Tempo run', short: 'Tempo', color: '#F59E0B', tint: '#FFF6E5', icon: 'speedometer',
    baseXp: 20, hard: true, unlockStage: 3,
    purpose: 'Comfortably hard. You could speak a few words, not sentences.',
    why: 'Tempo running raises the pace you can hold for a long time.',
  },
  threshold: {
    type: 'threshold', label: 'Threshold', short: 'Threshold', color: '#F97316', tint: '#FFF0E6', icon: 'pulse',
    baseXp: 20, hard: true, unlockStage: 3,
    purpose: 'Controlled hard blocks, just below your limit.',
    why: 'Threshold work pushes back the point where you start to tire quickly.',
  },
  intervals: {
    type: 'intervals', label: 'Intervals', short: 'Intervals', color: '#EF4444', tint: '#FEECEC', icon: 'repeat',
    baseXp: 25, hard: true, unlockStage: 4,
    purpose: 'Fast repeats with recoveries. Quality over quantity.',
    why: 'Intervals sharpen speed and running economy.',
  },
  vo2max: {
    type: 'vo2max', label: 'VO2max', short: 'VO2max', color: '#E11D48', tint: '#FDEAF0', icon: 'heart',
    baseXp: 25, hard: true, unlockStage: 4,
    purpose: 'Hard 3 to 5 minute efforts. Your top gear.',
    why: 'VO2max sessions raise the ceiling of your aerobic fitness.',
  },
  racepace: {
    type: 'racepace', label: 'Race-pace run', short: 'Race pace', color: '#0EA5E9', tint: '#E5F6FE', icon: 'flag',
    baseXp: 20, hard: true, unlockStage: 4,
    purpose: 'Blocks at your goal race pace. Practise the rhythm.',
    why: 'Race-pace work grows as the race nears, so goal pace feels familiar on the day.',
  },
  longpace: {
    type: 'longpace', label: 'Long run + race pace', short: 'Long + pace', color: '#2563EB', tint: '#EAF2FF', icon: 'flag',
    baseXp: 20, hard: false, unlockStage: 4,
    purpose: 'A long run with goal-pace segments near the end.',
    why: 'Half and full marathon builds use long runs with goal-pace segments to get used to race pace on tired legs.',
  },
  timetrial: {
    type: 'timetrial', label: 'Time trial', short: 'Time trial', color: '#FF6B2C', tint: '#FFEFE7', icon: 'trophy',
    baseXp: 30, hard: true, unlockStage: 5,
    purpose: 'Your Challenge finale. Run it your way.',
    why: 'A time trial shows how far your training has taken you.',
  },
  showup: {
    type: 'showup', label: 'Just show up', short: 'Show up', color: '#14B8A6', tint: '#E6FAF7', icon: 'walk',
    baseXp: 8, hard: false, unlockStage: 0,
    purpose: '10 easy minutes. Leaving the house is the win.',
    why: 'On a bad day the habit matters more than the distance.',
  },
};

export const REST_COLOR = '#94A3B8';

/** Beginner path. Levels plus kept weeks unlock the next stage. */
export const UNLOCK_PATH = [
  { stage: 0, title: 'Any run counts', icon: 'footsteps', level: 1, keptWeeks: 0, line: 'Run your weekly count, any days, any length.' },
  { stage: 1, title: 'Build your own week', icon: 'construct', level: 3, keptWeeks: 3, line: 'You have a habit. Time to plan your week.' },
  { stage: 2, title: 'Strides & hills', icon: 'trending-up', level: 5, keptWeeks: 6, line: 'Your legs are ready for a little power.' },
  { stage: 3, title: 'Tempo & threshold', icon: 'speedometer', level: 7, keptWeeks: 9, line: 'Your base is ready for faster running.' },
  { stage: 4, title: 'Intervals & race pace', icon: 'repeat', level: 9, keptWeeks: 12, line: 'You have earned your top gear.' },
  { stage: 5, title: 'Challenges (optional)', icon: 'trophy', level: 11, keptWeeks: 16, line: 'For when you want to step up your game.' },
];

const r = (min: number, max: number, unit: Range['unit']): Range => ({ min, max, unit });

/** Builds the structured steps for a workout type at a given size. */
export function buildSteps(type: WorkoutType, range: Range): WorkoutStep[] {
  const mid = Math.round(((range.min + range.max) / 2) * 10) / 10;
  switch (type) {
    case 'runwalk':
      return [
        { kind: 'warmup', label: 'Brisk walk', value: 5, unit: 'min', intensity: 1 },
        { kind: 'run', label: 'Easy jog', value: 1, unit: 'min', intensity: 2, repeat: 8 },
        { kind: 'walk', label: 'Walk', value: 1.5, unit: 'min', intensity: 1, repeat: 8 },
        { kind: 'cooldown', label: 'Walk', value: 5, unit: 'min', intensity: 1 },
      ];
    case 'easy':
    case 'long':
      return [{ kind: 'run', label: 'Conversational pace', value: mid, unit: range.unit, intensity: type === 'long' ? 2 : 2 }];
    case 'showup':
      return [{ kind: 'run', label: 'Any pace you like', value: 10, unit: 'min', intensity: 1 }];
    case 'strides':
      return [
        { kind: 'run', label: 'Easy', value: Math.max(1, mid - 1), unit: range.unit, intensity: 2 },
        { kind: 'run', label: 'Stride, relaxed and fast', value: 20, unit: 's', intensity: 4, repeat: 6 },
        { kind: 'recover', label: 'Walk back', value: 60, unit: 's', intensity: 1, repeat: 6 },
      ];
    case 'hills':
      return [
        { kind: 'warmup', label: 'Easy warm-up', value: 10, unit: 'min', intensity: 2 },
        { kind: 'run', label: 'Hill, strong effort', value: 60, unit: 's', intensity: 4, repeat: 6 },
        { kind: 'recover', label: 'Jog down', value: 90, unit: 's', intensity: 1, repeat: 6 },
        { kind: 'cooldown', label: 'Easy cool-down', value: 10, unit: 'min', intensity: 2 },
      ];
    case 'tempo':
      return [
        { kind: 'warmup', label: 'Easy warm-up', value: 10, unit: 'min', intensity: 2 },
        { kind: 'run', label: 'Tempo', value: 20, unit: 'min', intensity: 3 },
        { kind: 'cooldown', label: 'Easy cool-down', value: 10, unit: 'min', intensity: 2 },
      ];
    case 'threshold':
      return [
        { kind: 'warmup', label: 'Easy warm-up', value: 12, unit: 'min', intensity: 2 },
        { kind: 'run', label: 'Threshold', value: 8, unit: 'min', intensity: 4, repeat: 3 },
        { kind: 'recover', label: 'Easy jog', value: 2, unit: 'min', intensity: 1, repeat: 3 },
        { kind: 'cooldown', label: 'Easy cool-down', value: 10, unit: 'min', intensity: 2 },
      ];
    case 'intervals':
      return [
        { kind: 'warmup', label: 'Easy warm-up', value: 12, unit: 'min', intensity: 2 },
        { kind: 'run', label: '1 km fast', value: 1, unit: 'km', intensity: 5, repeat: 5 },
        { kind: 'recover', label: 'Jog', value: 90, unit: 's', intensity: 1, repeat: 5 },
        { kind: 'cooldown', label: 'Easy cool-down', value: 10, unit: 'min', intensity: 2 },
      ];
    case 'vo2max':
      return [
        { kind: 'warmup', label: 'Easy warm-up', value: 12, unit: 'min', intensity: 2 },
        { kind: 'run', label: 'Hard', value: 3, unit: 'min', intensity: 5, repeat: 5 },
        { kind: 'recover', label: 'Jog', value: 3, unit: 'min', intensity: 1, repeat: 5 },
        { kind: 'cooldown', label: 'Easy cool-down', value: 10, unit: 'min', intensity: 2 },
      ];
    case 'racepace':
      return [
        { kind: 'warmup', label: 'Easy warm-up', value: 12, unit: 'min', intensity: 2 },
        { kind: 'run', label: 'Goal race pace', value: 2, unit: 'km', intensity: 4, repeat: 3 },
        { kind: 'recover', label: 'Easy jog', value: 2, unit: 'min', intensity: 1, repeat: 3 },
        { kind: 'cooldown', label: 'Easy cool-down', value: 10, unit: 'min', intensity: 2 },
      ];
    case 'longpace':
      return [
        { kind: 'run', label: 'Easy long running', value: Math.max(1, Math.round(mid * 0.7)), unit: range.unit, intensity: 2 },
        { kind: 'run', label: 'Goal race pace', value: Math.max(1, Math.round(mid * 0.3)), unit: range.unit, intensity: 4 },
      ];
    case 'timetrial':
      return [
        { kind: 'warmup', label: 'Easy warm-up', value: 12, unit: 'min', intensity: 2 },
        { kind: 'run', label: 'Time trial, even effort', value: mid, unit: 'km', intensity: 5 },
        { kind: 'cooldown', label: 'Easy cool-down', value: 10, unit: 'min', intensity: 2 },
      ];
  }
}

export function rangeFor(type: WorkoutType, base: Range): Range {
  switch (type) {
    case 'long':
    case 'longpace':
      return base.unit === 'km'
        ? r(Math.round(base.max * 1.3), Math.round(base.max * 1.6), 'km')
        : r(Math.round((base.max * 1.1) / 5) * 5, Math.round((base.max * 1.3) / 5) * 5, 'min');
    case 'showup':
      return r(10, 10, 'min');
    case 'runwalk':
      return r(25, 30, 'min');
    case 'tempo':
    case 'threshold':
    case 'hills':
      return base.unit === 'km' ? r(6, 8, 'km') : r(35, 45, 'min');
    case 'racepace':
    case 'intervals':
    case 'vo2max':
      return base.unit === 'km' ? r(8, 10, 'km') : r(40, 50, 'min');
    case 'timetrial':
      return r(5, 5, 'km');
    default:
      return base;
  }
}

export function formatRange(range: Range): string {
  if (range.min === range.max) return `${range.min} ${range.unit}`;
  return `${range.min}–${range.max} ${range.unit}`;
}

/** Seconds for one repetition of a step, assuming a pace for km steps. */
export function stepSeconds(step: WorkoutStep, paceSecPerKm = 360): number {
  switch (step.unit) {
    case 's':
      return step.value;
    case 'min':
      return step.value * 60;
    case 'km':
      return step.value * paceSecPerKm;
    case 'm':
      return (step.value / 1000) * paceSecPerKm;
  }
}

/** Expands repeated steps into the order the runner does them (run, recover, run, ...). */
export function expandSteps(steps: WorkoutStep[]): WorkoutStep[] {
  const out: WorkoutStep[] = [];
  let i = 0;
  while (i < steps.length) {
    const s = steps[i];
    const next = steps[i + 1];
    if (s.repeat && next && next.repeat === s.repeat) {
      for (let k = 0; k < s.repeat; k++) {
        out.push({ ...s, repeat: undefined });
        out.push({ ...next, repeat: undefined });
      }
      i += 2;
    } else if (s.repeat) {
      for (let k = 0; k < s.repeat; k++) out.push({ ...s, repeat: undefined });
      i += 1;
    } else {
      out.push(s);
      i += 1;
    }
  }
  return out;
}
