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
  /** Only offered to absolute beginners (code G5). */
  beginnerOnly?: boolean;
  purpose: string;
  why: string;
}

export const CATALOG: Record<WorkoutType, WorkoutMeta> = {
  runwalk: {
    type: 'runwalk', label: 'Run / walk', short: 'Run/walk', color: '#22C55E', tint: '#E8FBEF', icon: 'walk',
    baseXp: 10, hard: false, unlockStage: 0, beginnerOnly: true,
    purpose: 'For absolute beginners: the easy run, with walking breaks built in.',
    why: 'Short running spells with walks let your legs adapt without getting sore. Once you can run 30 minutes non-stop, easy runs take over.',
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
    baseXp: 12, hard: false, unlockStage: 4,
    purpose: 'Easy running with a few short, relaxed fast bursts.',
    why: 'Strides teach good form at speed without tiring you out.',
  },
  hills: {
    type: 'hills', label: 'Hill repeats', short: 'Hills', color: '#A855F7', tint: '#F5EDFF', icon: 'trending-up',
    baseXp: 18, hard: true, unlockStage: 4,
    purpose: 'Strength in disguise. Short climbs, easy jog down.',
    why: 'Hills build leg strength and power with less pounding than flat speed work.',
  },
  tempo: {
    type: 'tempo', label: 'Tempo run', short: 'Tempo', color: '#F59E0B', tint: '#FFF6E5', icon: 'speedometer',
    baseXp: 20, hard: true, unlockStage: 2,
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
    baseXp: 25, hard: true, unlockStage: 3,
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

/** Beginner path. Kept weeks move it along; only the planner asks for a level. Read through compass.ts. */
export const UNLOCK_PATH = [
  { stage: 0, title: 'Any run counts', icon: 'footsteps', level: 1, keptWeeks: 0, line: 'Run your weekly count, any days, any length.' },
  { stage: 1, title: 'Build your own week', icon: 'construct', level: 3, keptWeeks: 0, line: 'You know the ropes. Time to plan your week.' },
  { stage: 2, title: 'Tempo runs', icon: 'speedometer', level: 1, keptWeeks: 1, line: 'Your first taste of comfortably hard running.' },
  { stage: 3, title: 'Threshold & intervals', icon: 'pulse', level: 1, keptWeeks: 2, line: 'Time for structured faster running.' },
  { stage: 4, title: 'VO2max, race pace, strides & hills', icon: 'repeat', level: 1, keptWeeks: 3, line: 'You have earned your top gear.' },
];

/** "Level 3", "2 kept weeks" or "Open". */
export const unlockText = (s: (typeof UNLOCK_PATH)[number]) =>
  [s.level > 1 && `Level ${s.level}`, s.keptWeeks > 0 && `${s.keptWeeks} kept week${s.keptWeeks > 1 ? 's' : ''}`].filter(Boolean).join(' and ') || 'Open';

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

/** Sizes for a runner's week: easy and long runs as ranges to land in. */
export interface RunSizes {
  easy: Range;
  long: Range;
  weeklyKm: number;
  /** The long run's share of the week the sizes aim for. */
  longShare: number;
}

/** The shortest useful long and easy runs for someone who can run 30 minutes. */
const MIN_LONG_KM = 5.5;
const MIN_EASY_KM = 3;

const half = (n: number) => Math.max(1, Math.round(n * 2) / 2);
const band = (mid: number, lo: number, hi: number): Range => r(half(mid * lo), Math.max(half(mid * lo) + 1, half(mid * hi)), 'km');

/**
 * Easy and long run sizes from weekly distance and runs per week. The long
 * run aims for about twice an easy run (Pfitzinger, Hudson), capped at about
 * 35% of the week, or 40% when running 3 times a week or fewer (code D2). It
 * also stays close to the longest run the runner has done lately.
 */
export function runSizes(weeklyKm: number, runsPerWeek: number, longestKm = 0): RunSizes {
  const n = Math.min(7, Math.max(2, Math.round(runsPerWeek)));
  const w = Math.max(6, weeklyKm);
  const longShare = Math.min(2 / (n + 1), n <= 3 ? 0.4 : 0.35);
  // Anyone sized in km can already run 30 minutes, so low mileage never shrinks a long run below that.
  const share = Math.max(w * longShare, Math.min(longestKm * 0.9, w * 0.4));
  // Never a leap past what they have already run in one go.
  const reach = longestKm > 0 ? Math.max(longestKm, w / n) * 1.05 : Infinity;
  const long = Math.max(MIN_LONG_KM, Math.min(share, reach));
  const easy = Math.min(Math.max((w - long) / (n - 1), MIN_EASY_KM), long / 1.5);
  return { easy: band(easy, 0.85, 1.15), long: band(long, 0.9, 1.15), weeklyKm: w, longShare };
}

/** A sensible starting size for each kind of run, before the runner adjusts it. */
export function rangeFor(type: WorkoutType, sizes: RunSizes | Range): Range {
  const s: RunSizes = 'easy' in sizes ? sizes : { easy: sizes, long: sizes.unit === 'km' ? band(sizes.max * 1.8, 0.9, 1.15) : r(sizes.max + 10, sizes.max + 20, 'min'), weeklyKm: 0, longShare: 0 };
  const mid = (x: Range) => (x.min + x.max) / 2;
  const km = s.easy.unit === 'km';
  switch (type) {
    case 'long':
    case 'longpace':
      return s.long;
    case 'showup':
      return r(10, 10, 'min');
    case 'runwalk':
      return r(20, 30, 'min');
    case 'tempo':
    case 'threshold':
    case 'hills':
      return km ? band(mid(s.easy) * 1.1, 0.9, 1.15) : r(35, 45, 'min');
    case 'racepace':
    case 'intervals':
    case 'vo2max':
      return km ? band(mid(s.easy) * 1.2, 0.9, 1.15) : r(40, 50, 'min');
    case 'timetrial':
      return r(5, 5, 'km');
    default:
      return s.easy;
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
