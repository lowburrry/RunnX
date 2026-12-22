/**
 * RunnX workout library: concrete, research-backed session variations for
 * every workout type, graded by load (1 gentle to 5 very hard). Runners pick
 * a variation, or build their own inside a type with buildCustomVariant.
 *
 * Loads are coaching judgement, cross-checked against estimateLoad so they
 * stay comparable across types. Harder variations earn a bigger XP multiplier.
 * Pure data and functions: no React Native imports.
 */
import type { Evidence } from './guardrails';
import type { WorkoutStep, WorkoutType } from './types';

export type WorkoutLoad = 1 | 2 | 3 | 4 | 5;
export type RaceFocus = 'mile' | '5k' | '10k' | 'half' | 'marathon';
export type VariantPhase = 'base' | 'build' | 'peak' | 'taper';

/** Finer grouping than WorkoutType. Fartlek and speed map onto 'intervals', progression runs onto 'tempo' or 'long'. */
export type WorkoutFamily =
  | 'easy'
  | 'showup'
  | 'runwalk'
  | 'strides'
  | 'hills'
  | 'fartlek'
  | 'speed'
  | 'tempo'
  | 'progression'
  | 'threshold'
  | 'vo2max'
  | 'racepace'
  | 'longpace'
  | 'long'
  | 'timetrial'
  | 'custom';

export interface WorkoutVariant {
  id: string;
  type: WorkoutType;
  family: WorkoutFamily;
  name: string;
  summary: string;
  /** 1 gentle to 5 very hard; comparable across types. */
  load: WorkoutLoad;
  /** Multiplies the type's base XP; follows XP_MULTIPLIER[load]. */
  xpMultiplier: number;
  steps: WorkoutStep[];
  /** Includes warm-up and cool-down, at typical recreational paces. */
  approxMinutes: number;
  raceFocus?: RaceFocus[];
  phase?: VariantPhase[];
  /** Plain-language execution cue with an effort guide. */
  howTo: string;
  why: string;
  source: string;
  evidence: Evidence;
  /** Nice to have, never required: skipping it costs little. */
  optional?: boolean;
  /** Needs extra know-how or terrain; shown with an "advanced" badge. */
  advanced?: boolean;
  /** A flat, simpler session that trains much the same thing. */
  alternativeId?: string;
  custom?: boolean;
}

export const LOAD_LABELS: Record<WorkoutLoad, string> = {
  1: 'Gentle',
  2: 'Moderate',
  3: 'Solid',
  4: 'Hard',
  5: 'Very hard',
};

/** XP multiplier per load: 1.0 for gentle up to 1.6 for very hard. */
export const XP_MULTIPLIER: Record<WorkoutLoad, number> = { 1: 1, 2: 1.15, 3: 1.3, 4: 1.45, 5: 1.6 };

export const FAMILY_LABELS: Record<WorkoutFamily, string> = {
  easy: 'Easy runs',
  showup: 'Just show up',
  runwalk: 'Run / walk',
  strides: 'Strides & pickups',
  hills: 'Hills',
  fartlek: 'Fartlek',
  speed: 'Speed (mile & 5 km)',
  tempo: 'Tempo',
  progression: 'Progression runs',
  threshold: 'Threshold',
  vo2max: 'VO2max',
  racepace: 'Race pace',
  longpace: 'Long run + race pace',
  long: 'Long runs',
  timetrial: 'Time trials',
  custom: 'My workouts',
};

/** Full references behind the short source labels used below. */
export const WORKOUT_SOURCES: Record<string, string> = {
  'Daniels 2022': 'Daniels J. Daniels’ Running Formula, 4th ed. Human Kinetics, 2022.',
  'Pfitzinger 2019': 'Pfitzinger P, Douglas S. Advanced Marathoning, 3rd ed. Human Kinetics, 2019.',
  'Pfitzinger 2015': 'Pfitzinger P, Latter P. Faster Road Racing: 5K to Half Marathon. Human Kinetics, 2015.',
  'Hudson 2008': 'Hudson B, Fitzgerald M. Run Faster from the 5K to the Marathon. Broadway Books, 2008.',
  'Humphrey 2016': 'Humphrey L, Hanson K, Hanson K. Hansons Marathon Method, 2nd ed. VeloPress, 2016.',
  'Magness 2014': 'Magness S. The Science of Running. Origin Press, 2014 (includes Renato Canova’s marathon methods).',
  'Casado 2023': 'Casado A, Foster C, Bakken M, Tjelta LI. Does lactate-guided threshold interval training within a high-volume low-intensity approach represent the “next step” in the evolution of distance running training? Int J Environ Res Public Health 2023;20(5):3782.',
  'Haugen 2022': 'Haugen T, Sandbakk Ø, Seiler S, Tønnessen E. The training characteristics of world-class distance runners. Sports Med Open 2022;8:46.',
  'Helgerud 2007': 'Helgerud J et al. Aerobic high-intensity intervals improve VO2max more than moderate training. Med Sci Sports Exerc 2007;39(4):665-671.',
  'Seiler 2013': 'Seiler S, Jøranson K, Olesen BV, Hetlelid KJ. Adaptations to aerobic interval training: interactive effects of exercise intensity and total work duration. Scand J Med Sci Sports 2013;23(1):74-83.',
  'Billat 2001': 'Billat LV. Interval training for performance: a scientific and empirical practice. Part I: aerobic interval training. Sports Med 2001;31(1):13-31.',
  'Billat 2000': 'Billat VL et al. Intermittent runs at the velocity associated with maximal oxygen uptake enables subjects to remain at maximal oxygen uptake for a longer time than intense but submaximal runs. Eur J Appl Physiol 2000;81(3):188-196.',
  'Bacon 2013': 'Bacon AP, Carter RE, Ogle EA, Joyner MJ. VO2max trainability and high intensity interval training in humans: a meta-analysis. PLoS One 2013;8(9):e73182.',
  'Rønnestad 2020': 'Rønnestad BR et al. Superior performance improvements in elite cyclists following short-interval vs effort-matched long-interval training. Scand J Med Sci Sports 2020;30(5):849-857.',
  'Seiler 2010': 'Seiler S. What is best practice for training intensity and duration distribution in endurance athletes? Int J Sports Physiol Perform 2010;5(3):276-291.',
  'NHS C25K': 'NHS. Couch to 5K running plan (week 1 to 9). nhs.uk.',
  'Galloway': 'Galloway J. Run Walk Run method. jeffgalloway.com.',
  'Moneghetti': 'Steve Moneghetti’s “Mona fartlek”, as described by Runner’s World and Outside.',
  'r/AdvancedRunning': 'r/AdvancedRunning wiki and FAQ: workout types and training paces.',
};

// Step helpers -----------------------------------------------------------------

type StepUnit = WorkoutStep['unit'];
type Intensity = WorkoutStep['intensity'];

const wu = (value = 12): WorkoutStep => ({ kind: 'warmup', label: 'Easy warm-up', value, unit: 'min', intensity: 2 });
const cd = (value = 10): WorkoutStep => ({ kind: 'cooldown', label: 'Easy cool-down', value, unit: 'min', intensity: 2 });
const go = (label: string, value: number, unit: StepUnit, intensity: Intensity, repeat?: number): WorkoutStep =>
  repeat && repeat > 1 ? { kind: 'run', label, value, unit, intensity, repeat } : { kind: 'run', label, value, unit, intensity };
const jog = (value: number, unit: StepUnit, repeat?: number, label = 'Easy jog'): WorkoutStep =>
  repeat && repeat > 1 ? { kind: 'recover', label, value, unit, intensity: 1, repeat } : { kind: 'recover', label, value, unit, intensity: 1 };
const walk = (value: number, unit: StepUnit, repeat?: number, label = 'Walk'): WorkoutStep =>
  repeat && repeat > 1 ? { kind: 'walk', label, value, unit, intensity: 1, repeat } : { kind: 'walk', label, value, unit, intensity: 1 };
const easy = (value: number, unit: StepUnit = 'min', label = 'Easy, conversational'): WorkoutStep => go(label, value, unit, 2);

/** Typical recreational paces (s/km) by intensity, used to turn distances into minutes. */
const PACE: Record<Intensity, number> = { 1: 420, 2: 370, 3: 320, 4: 300, 5: 270 };
const WALK_PACE = 720;

function stepMinutes(step: WorkoutStep): number {
  const pace = step.kind === 'walk' ? WALK_PACE : PACE[step.intensity];
  const one = step.unit === 'min' ? step.value : step.unit === 's' ? step.value / 60 : ((step.unit === 'km' ? step.value : step.value / 1000) * pace) / 60;
  return one * (step.repeat ?? 1);
}

/** Total minutes of a step list, warm-up and cool-down included. */
export function variantMinutes(steps: WorkoutStep[]): number {
  return Math.round(steps.reduce((t, s) => t + stepMinutes(s), 0));
}

/** Strain points per minute at each intensity. */
const STRAIN: Record<Intensity, number> = { 1: 0.3, 2: 1, 3: 2, 4: 3, 5: 5 };
const LOAD_CUTS = [50, 85, 125, 170];

/**
 * Estimates a session's load from its steps, like a simplified session-RPE / TRIMP.
 * score = Σ minutes × strain, where strain per minute is 0.3 (walk or recovery jog),
 * 1 (easy), 2 (steady / marathon pace), 3 (threshold / half to 10 km pace) and
 * 5 (5 km pace and faster). Distances become minutes at typical recreational paces.
 * load: score < 50 → 1, < 85 → 2, < 125 → 3, < 170 → 4, otherwise 5.
 * Example: 12 min warm-up + 3 × 10 min threshold (2 min jogs) + 10 min cool-down ≈ 114 → 3.
 */
export function estimateLoad(steps: WorkoutStep[]): { score: number; load: WorkoutLoad } {
  const score = Math.round(steps.reduce((t, s) => t + stepMinutes(s) * STRAIN[s.intensity], 0));
  const load = (LOAD_CUTS.filter((c) => score >= c).length + 1) as WorkoutLoad;
  return { score, load };
}

type Draft = Omit<WorkoutVariant, 'xpMultiplier' | 'approxMinutes'>;
const v = (d: Draft): WorkoutVariant => ({ ...d, xpMultiplier: XP_MULTIPLIER[d.load], approxMinutes: variantMinutes(d.steps) });

const EASY_CUE = 'Conversational: you can speak in full sentences. RPE 3 to 4 out of 10. Slow down on hills and in heat.';
const T_CUE = 'Comfortably hard and controlled: about the pace you could race for an hour (a touch slower than 10 km pace). You can say a few words, not sentences. RPE 7.';
const SUB_T_CUE = 'Controlled threshold, a notch below your one-hour race pace. Finish every rep feeling you could do one more. RPE 6 to 7.';
const VO2_CUE = 'Hard but even: about 3 to 5 km race effort, breathing heavily by the end of each rep. Same pace for every rep. RPE 8 to 9.';
const MILE_CUE = 'Fast and relaxed, at about mile race pace. Stay tall, quick feet, loose shoulders. Take the full recovery so every rep stays quick and smooth.';
const FARTLEK_CUE = 'No watch pace needed: surge to a strong effort (about 5 to 10 km race feel, RPE 7 to 8), then float at an easy jog until the next one.';

// The library --------------------------------------------------------------------

export const WORKOUT_LIBRARY: WorkoutVariant[] = [
  // Easy -----------------------------------------------------------------------
  v({
    id: 'easy-recovery-25', type: 'easy', family: 'easy', name: 'Recovery jog 25 min', load: 1,
    summary: 'A short, very easy jog the day after a hard session.',
    steps: [easy(25, 'min', 'Very easy jog')],
    phase: ['base', 'build', 'peak', 'taper'],
    howTo: 'Slower than your normal easy pace. RPE 2 to 3. If in doubt, go slower.',
    why: 'Light running adds aerobic volume and blood flow without adding fatigue before the next hard day.',
    source: 'Pfitzinger 2019', evidence: 'Coaching practice',
  }),
  v({
    id: 'easy-30', type: 'easy', family: 'easy', name: 'Easy 30 min', load: 1,
    summary: 'The bread and butter of every plan.',
    steps: [easy(30)],
    phase: ['base', 'build', 'peak', 'taper'],
    howTo: EASY_CUE,
    why: 'About 80% of training at every level is easy. It builds the aerobic engine and lets the hard days work.',
    source: 'Seiler 2010; Haugen 2022', evidence: 'Strong',
  }),
  v({
    id: 'easy-45', type: 'easy', family: 'easy', name: 'Easy 45 min', load: 1,
    summary: 'A standard easy run once your base is built.',
    steps: [easy(45)],
    phase: ['base', 'build', 'peak'],
    howTo: EASY_CUE,
    why: 'Longer easy runs grow capillaries and mitochondria with little cost to recovery.',
    source: 'Seiler 2010; Haugen 2022', evidence: 'Strong',
  }),
  v({
    id: 'easy-60', type: 'easy', family: 'easy', name: 'Easy 60 min', load: 2,
    summary: 'A full hour, easy. A medium-long run for higher-volume weeks.',
    steps: [easy(60)],
    phase: ['base', 'build', 'peak'],
    howTo: EASY_CUE,
    why: 'Pfitzinger’s medium-long runs add a second endurance stimulus to the week without the cost of a long run.',
    source: 'Pfitzinger 2019', evidence: 'Coaching practice',
  }),

  // Just show up ---------------------------------------------------------------
  v({
    id: 'showup-10', type: 'showup', family: 'showup', name: '10 easy minutes', load: 1,
    summary: 'The minimum. Leaving the house is the win.',
    steps: [go('Any pace you like', 10, 'min', 1)],
    howTo: 'Walk, jog, whatever you feel like. No pace, no pressure.',
    why: 'On a bad day the habit matters more than the distance.',
    source: 'Coaching practice', evidence: 'Coaching practice',
  }),

  // Run / walk -----------------------------------------------------------------
  v({
    id: 'rw-30s-90s', type: 'runwalk', family: 'runwalk', name: 'Run 30 s / walk 90 s × 10', load: 1,
    summary: 'The very first step: tiny running spells, lots of walking.',
    steps: [walk(5, 'min', undefined, 'Brisk walk'), go('Easy jog', 30, 's', 2, 10), walk(90, 's', 10), walk(5, 'min', undefined, 'Easy walk')],
    phase: ['base'],
    howTo: 'Jog so slowly you could chat. Walk briskly in the breaks. If 30 s feels hard, jog for 15 s instead.',
    why: 'Short running spells with walks let muscles, tendons and bones adapt without soreness.',
    source: 'Galloway', evidence: 'Coaching practice',
  }),
  v({
    id: 'rw-60s-90s', type: 'runwalk', family: 'runwalk', name: 'Run 1 min / walk 90 s × 8', load: 1,
    summary: 'Week one of Couch to 5K.',
    steps: [walk(5, 'min', undefined, 'Brisk walk'), go('Easy jog', 1, 'min', 2, 8), walk(90, 's', 8), walk(5, 'min', undefined, 'Easy walk')],
    phase: ['base'],
    howTo: 'Easy jog, brisk walk. Repeat the same session three times before moving on.',
    why: 'The NHS Couch to 5K starts here and has taken millions of beginners to 30 min of running.',
    source: 'NHS C25K', evidence: 'Coaching practice',
  }),
  v({
    id: 'rw-3-1', type: 'runwalk', family: 'runwalk', name: 'Run 3 min / walk 1 min × 6', load: 1,
    summary: 'Longer running spells once 1 minute feels easy.',
    steps: [walk(5, 'min', undefined, 'Brisk walk'), go('Easy jog', 3, 'min', 2, 6), walk(1, 'min', 6), walk(5, 'min', undefined, 'Easy walk')],
    phase: ['base'],
    howTo: 'Conversational jog. Take every walk break, even when you feel good.',
    why: 'Grow the running spell before the total time: small steps keep injury risk low.',
    source: 'NHS C25K; Galloway', evidence: 'Coaching practice',
  }),
  v({
    id: 'rw-5-1', type: 'runwalk', family: 'runwalk', name: 'Run 5 min / walk 1 min × 5', load: 2,
    summary: 'Nearly running continuously. The bridge to a 30 min run.',
    steps: [walk(5, 'min', undefined, 'Brisk walk'), go('Easy jog', 5, 'min', 2, 5), walk(1, 'min', 5), walk(5, 'min', undefined, 'Easy walk')],
    phase: ['base'],
    howTo: 'Same easy jog. Many experienced runners keep short walk breaks on long runs too.',
    why: 'Planned walk breaks cut fatigue and keep pace steady for runners still building durability.',
    source: 'Galloway; NHS C25K', evidence: 'Coaching practice',
  }),

  // Strides and pickups --------------------------------------------------------
  v({
    id: 'pickups-6x30s', type: 'strides', family: 'strides', name: 'Easy run + 6 × 30 s pickups', load: 1,
    summary: 'The simple version of strides: just speed up a little, no technique needed.',
    steps: [easy(25), go('Pick up the pace', 30, 's', 3, 6), jog(90, 's', 6), easy(5)],
    phase: ['base', 'build', 'peak', 'taper'],
    howTo: 'Near the end of an easy run, speed up to a strong but comfortable pace for 30 s (think "a bit faster than parkrun pace"), then jog easy for 90 s. No track, no counting metres.',
    why: 'Short faster spells wake up the legs and practise a quicker rhythm with almost no extra fatigue.',
    source: 'Hudson 2008; r/AdvancedRunning', evidence: 'Coaching practice',
    alternativeId: 'easy-30',
  }),
  v({
    id: 'strides-6x20s', type: 'strides', family: 'strides', name: 'Easy run + 6 × 20 s strides', load: 1,
    summary: 'Optional: relaxed, fast strides after an easy run.',
    steps: [easy(30), go('Stride: build to fast, stay relaxed', 20, 's', 4, 6), walk(60, 's', 6, 'Walk back')],
    phase: ['base', 'build', 'peak', 'taper'],
    howTo: 'On a flat stretch, build over the first 5 s to about mile race pace, hold it smoothly, ease off. Never sprint flat out. Walk back fully recovered. Skip it on days you feel flat.',
    why: 'Strides improve running economy and form at speed, and prepare the legs for faster work. Optional: easy running alone still builds most of your fitness.',
    source: 'Daniels 2022; Hudson 2008', evidence: 'Coaching practice',
    optional: true, advanced: true, alternativeId: 'pickups-6x30s',
  }),

  // Hills ----------------------------------------------------------------------
  v({
    id: 'hills-sprints-8x10s', type: 'hills', family: 'hills', name: 'Easy run + 8 × 10 s hill sprints', load: 2,
    summary: 'Optional: very short, all-out sprints up a steep hill.',
    steps: [wu(15), go('Hill sprint, steep, max effort', 10, 's', 5, 8), walk(90, 's', 8, 'Walk down, full rest'), cd(10)],
    phase: ['base', 'build'],
    howTo: 'Find a steep hill (6 to 10%). Sprint hard for 8 to 10 s, walk down and rest fully. Start with 4 to 6 and add 1 to 2 a week. Stop if anything tightens.',
    why: 'Maximal hill sprints build leg power and stiffness with low injury risk because the slope limits impact. Hard to do without a hill, so a flat fartlek works too.',
    source: 'Hudson 2008', evidence: 'Coaching practice',
    optional: true, advanced: true, alternativeId: 'fartlek-10x30s',
  }),
  v({
    id: 'hills-8x60s', type: 'hills', family: 'hills', name: '8 × 60 s hill repeats', load: 3,
    summary: 'Classic hill repeats at strong effort, jog down.',
    steps: [wu(12), go('Uphill, strong effort', 60, 's', 4, 8), jog(2, 'min', 8, 'Jog back down'), cd(10)],
    raceFocus: ['5k', '10k', 'half'],
    phase: ['base', 'build'],
    howTo: 'On a moderate hill (4 to 6%), run up at about 5 km effort (RPE 8): drive the arms, short quick steps. Jog down slowly. Ignore pace, uphill pace is always slower.',
    why: 'Hill repeats build strength and VO2max with less pounding than flat speed work. No hill? Do the flat fartlek instead.',
    source: 'Hudson 2008; Pfitzinger 2015', evidence: 'Coaching practice',
    advanced: true, alternativeId: 'fartlek-10x1',
  }),
  v({
    id: 'hills-6x2min', type: 'hills', family: 'hills', name: '6 × 2 min long hill repeats', load: 3,
    summary: 'Long climbs at 10 km to 5 km effort.',
    steps: [wu(15), go('Long uphill, hard but even', 2, 'min', 4, 6), jog(3, 'min', 6, 'Jog back down'), cd(10)],
    raceFocus: ['10k', 'half', 'marathon'],
    phase: ['build'],
    howTo: 'On a long, gentle hill (3 to 5%), run up at about 10 km effort, even from bottom to top (RPE 8). Jog down. The last rep should feel like the first.',
    why: 'Longer hills combine strength with a big aerobic stimulus, a staple in Lydiard-style and Hudson programmes. No hill? The flat 6 × 2 min fartlek works the same engine.',
    source: 'Hudson 2008; Magness 2014', evidence: 'Coaching practice',
    advanced: true, alternativeId: 'fartlek-6x2',
  }),

  // Fartlek --------------------------------------------------------------------
  v({
    id: 'fartlek-10x30s', type: 'intervals', family: 'fartlek', name: 'Fartlek 10 × 30 s surges', load: 2,
    summary: 'Short surges inside an easy run. The flat stand-in for hill sprints.',
    steps: [wu(12), go('Surge, strong', 30, 's', 4, 10), jog(90, 's', 10, 'Float, easy'), cd(10)],
    raceFocus: ['mile', '5k', '10k'],
    phase: ['base', 'build'],
    howTo: FARTLEK_CUE,
    why: 'Fartlek ("speed play") adds faster running by feel, with no track or hill needed.',
    source: 'Hudson 2008; r/AdvancedRunning', evidence: 'Coaching practice',
  }),
  v({
    id: 'fartlek-pyramid', type: 'intervals', family: 'fartlek', name: 'Fartlek pyramid 1-2-3-2-1 min', load: 3,
    summary: 'Surges of 1, 2, 3, 2 and 1 min with 1 min floats.',
    steps: [
      wu(12),
      go('Surge 1 min', 1, 'min', 4), jog(1, 'min', undefined, 'Float'),
      go('Surge 2 min', 2, 'min', 4), jog(1, 'min', undefined, 'Float'),
      go('Surge 3 min', 3, 'min', 4), jog(1, 'min', undefined, 'Float'),
      go('Surge 2 min', 2, 'min', 4), jog(1, 'min', undefined, 'Float'),
      go('Surge 1 min', 1, 'min', 4),
      cd(10),
    ],
    raceFocus: ['5k', '10k'],
    phase: ['base', 'build'],
    howTo: FARTLEK_CUE + ' Run the longer surges a little more conservatively.',
    why: 'Mixing surge lengths keeps the session engaging and touches threshold and VO2max efforts.',
    source: 'Hudson 2008', evidence: 'Coaching practice',
  }),
  v({
    id: 'fartlek-10x1', type: 'intervals', family: 'fartlek', name: 'Fartlek 10 × 1 min on / 1 min off', load: 3,
    summary: 'The classic 1-on-1-off. The flat stand-in for short hill repeats.',
    steps: [wu(12), go('On: strong', 1, 'min', 4, 10), jog(1, 'min', 10, 'Off: easy float'), cd(10)],
    raceFocus: ['5k', '10k'],
    phase: ['base', 'build'],
    howTo: FARTLEK_CUE,
    why: 'Equal on and off spells build speed endurance by feel, anywhere.',
    source: 'Hudson 2008; Pfitzinger 2015', evidence: 'Coaching practice',
  }),
  v({
    id: 'fartlek-6x2', type: 'intervals', family: 'fartlek', name: 'Fartlek 6 × 2 min on / 1 min off', load: 3,
    summary: 'Longer surges at 10 km feel. The flat stand-in for long hill repeats.',
    steps: [wu(12), go('On: about 10 km effort', 2, 'min', 4, 6), jog(1, 'min', 6, 'Off: easy float'), cd(10)],
    raceFocus: ['10k', 'half'],
    phase: ['base', 'build'],
    howTo: 'Surge to about 10 km race effort (RPE 7 to 8), even through the 2 minutes, then float easy for 1 minute.',
    why: 'Two-minute efforts sit between threshold and VO2max and teach rhythm at race effort.',
    source: 'Hudson 2008; Pfitzinger 2015', evidence: 'Coaching practice',
  }),
  v({
    id: 'fartlek-mona', type: 'intervals', family: 'fartlek', name: 'Mona fartlek (20 min)', load: 3,
    summary: '2 × 90 s, 4 × 60 s, 4 × 30 s, 4 × 15 s, with equal floats.',
    steps: [
      wu(15),
      go('On 90 s', 90, 's', 4, 2), jog(90, 's', 2, 'Float 90 s'),
      go('On 60 s', 60, 's', 4, 4), jog(60, 's', 4, 'Float 60 s'),
      go('On 30 s', 30, 's', 5, 4), jog(30, 's', 4, 'Float 30 s'),
      go('On 15 s', 15, 's', 5, 4), jog(15, 's', 4, 'Float 15 s'),
      cd(10),
    ],
    raceFocus: ['5k', '10k', 'half'],
    phase: ['build', 'peak'],
    howTo: 'Ons get faster as they get shorter: 10 km effort for 90 s down to near mile effort for 15 s. Floats are a steady jog, not a walk.',
    why: 'Steve Moneghetti’s benchmark session: 20 min of continuous changes of pace, hard because the floats are short.',
    source: 'Moneghetti', evidence: 'Coaching practice',
  }),

  // Speed (mile and 5 km) --------------------------------------------------------
  v({
    id: 'speed-8x200', type: 'intervals', family: 'speed', name: '8 × 200 m at mile pace', load: 2,
    summary: 'Short, fast and fully recovered. Speed without much fatigue.',
    steps: [wu(15), go('200 m at mile pace', 200, 'm', 5, 8), jog(200, 'm', 8, '200 m easy jog'), cd(10)],
    raceFocus: ['mile', '5k'],
    phase: ['base', 'build', 'peak'],
    howTo: MILE_CUE,
    why: 'Daniels’ repetition (R) work improves speed and running economy; full recoveries keep form sharp.',
    source: 'Daniels 2022', evidence: 'Coaching practice',
  }),
  v({
    id: 'speed-12x200', type: 'intervals', family: 'speed', name: '12 × 200 m at mile pace', load: 3,
    summary: 'More volume of 200s once 8 feel smooth.',
    steps: [wu(15), go('200 m at mile pace', 200, 'm', 5, 12), jog(200, 'm', 12, '200 m easy jog'), cd(10)],
    raceFocus: ['mile', '5k'],
    phase: ['build', 'peak'],
    howTo: MILE_CUE,
    why: 'Daniels caps R work at about 5% of weekly distance; 12 × 200 is a full dose for most runners.',
    source: 'Daniels 2022', evidence: 'Coaching practice',
  }),
  v({
    id: 'speed-6x300', type: 'intervals', family: 'speed', name: '6 × 300 m at mile pace', load: 3,
    summary: 'A step up from 200s for mile and 5 km speed.',
    steps: [wu(15), go('300 m at mile pace', 300, 'm', 5, 6), jog(300, 'm', 6, '300 m easy jog'), cd(10)],
    raceFocus: ['mile', '5k'],
    phase: ['build', 'peak'],
    howTo: MILE_CUE,
    why: 'Longer R reps add speed endurance while recoveries stay long enough to hold form.',
    source: 'Daniels 2022', evidence: 'Coaching practice',
  }),
  v({
    id: 'speed-8x400', type: 'intervals', family: 'speed', name: '8 × 400 m at mile pace', load: 4,
    summary: 'The miler’s staple: 400s at goal mile pace.',
    steps: [wu(15), go('400 m at mile pace', 400, 'm', 5, 8), jog(400, 'm', 8, '400 m easy jog'), cd(10)],
    raceFocus: ['mile', '5k'],
    phase: ['build', 'peak'],
    howTo: MILE_CUE + ' Even splits: the last 400 should match the first.',
    why: 'Race-pace 400s teach mile rhythm and build tolerance to fast running.',
    source: 'Daniels 2022; Magness 2014', evidence: 'Coaching practice',
  }),
  v({
    id: 'speed-5x600', type: 'intervals', family: 'speed', name: '5 × 600 m at mile pace', load: 4,
    summary: 'Mile-specific and tough: long reps at race pace, full rest.',
    steps: [wu(15), go('600 m at mile pace', 600, 'm', 5, 5), jog(4, 'min', 5, 'Walk / jog, full rest'), cd(10)],
    raceFocus: ['mile'],
    phase: ['peak'],
    howTo: MILE_CUE + ' Only for runners with a few weeks of 200s and 400s behind them.',
    why: 'Longer reps at goal pace are among the most race-specific mile sessions.',
    source: 'Magness 2014; Daniels 2022', evidence: 'Coaching practice',
    advanced: true,
  }),

  // Tempo and progression ------------------------------------------------------
  v({
    id: 'tempo-15', type: 'tempo', family: 'tempo', name: '15 min tempo', load: 2,
    summary: 'A first taste of comfortably hard running.',
    steps: [wu(12), go('Tempo, comfortably hard', 15, 'min', 3), cd(10)],
    raceFocus: ['5k', '10k', 'half'],
    phase: ['base', 'build'],
    howTo: 'Comfortably hard: a pace you could hold for about 1 to 1.5 hours in a race. RPE 6 to 7.',
    why: 'Tempo running raises the pace you can hold for a long time.',
    source: 'Daniels 2022; Pfitzinger 2015', evidence: 'Coaching practice',
  }),
  v({
    id: 'tempo-20', type: 'tempo', family: 'tempo', name: '20 min tempo', load: 3,
    summary: 'Daniels’ steady threshold run.',
    steps: [wu(12), go('Tempo at threshold', 20, 'min', 4), cd(10)],
    raceFocus: ['5k', '10k', 'half'],
    phase: ['build', 'peak'],
    howTo: T_CUE,
    why: 'Daniels: a steady 20 min at threshold pace builds endurance and the mental side of holding pace.',
    source: 'Daniels 2022', evidence: 'Coaching practice',
  }),
  v({
    id: 'tempo-30-steady', type: 'tempo', family: 'tempo', name: '30 min steady tempo', load: 3,
    summary: 'Longer but a little gentler than threshold.',
    steps: [wu(12), go('Steady, between marathon and half pace', 30, 'min', 3), cd(10)],
    raceFocus: ['10k', 'half', 'marathon'],
    phase: ['base', 'build'],
    howTo: 'Steady: between marathon and half-marathon effort. Talking in short phrases is possible. RPE 6.',
    why: 'Steady-state running builds aerobic strength for longer races at a lower cost than true threshold.',
    source: 'Pfitzinger 2019; Magness 2014', evidence: 'Coaching practice',
  }),
  v({
    id: 'tempo-40-steady', type: 'tempo', family: 'tempo', name: '40 min steady tempo', load: 4,
    summary: 'A long steady effort for half and marathon builds.',
    steps: [wu(12), go('Steady, around marathon to half pace', 40, 'min', 3), cd(10)],
    raceFocus: ['half', 'marathon'],
    phase: ['build', 'peak'],
    howTo: 'Settle into a strong, sustainable rhythm around marathon to half-marathon effort. RPE 6. Don’t let it drift into a race.',
    why: 'Pfitzinger’s longer lactate-threshold runs are a key half and full marathon session.',
    source: 'Pfitzinger 2019', evidence: 'Coaching practice',
  }),
  v({
    id: 'prog-40', type: 'tempo', family: 'progression', name: '40 min progression run', load: 2,
    summary: 'Start easy, finish at tempo: 20 easy, 10 steady, 10 tempo.',
    steps: [easy(20, 'min', 'Easy'), go('Steady', 10, 'min', 3), go('Tempo', 10, 'min', 4), cd(5)],
    raceFocus: ['5k', '10k', 'half', 'marathon'],
    phase: ['base', 'build'],
    howTo: 'Each third a notch quicker. The last 10 min is comfortably hard (RPE 7), never a sprint.',
    why: 'Progression runs add quality gently: most of the run stays easy and you finish strong.',
    source: 'Magness 2014; Pfitzinger 2015', evidence: 'Coaching practice',
  }),
  v({
    id: 'prog-60-thirds', type: 'tempo', family: 'progression', name: '60 min progression in thirds', load: 4,
    summary: '20 easy, 20 steady, 20 at threshold.',
    steps: [easy(20, 'min', 'Easy'), go('Steady', 20, 'min', 3), go('Threshold', 20, 'min', 4), cd(5)],
    raceFocus: ['10k', 'half', 'marathon'],
    phase: ['build', 'peak'],
    howTo: 'Easy, then steady (RPE 5 to 6), then comfortably hard (RPE 7). Smooth gear changes.',
    why: 'Running faster on tired legs builds fatigue resistance for longer races.',
    source: 'Magness 2014', evidence: 'Coaching practice',
  }),

  // Threshold --------------------------------------------------------------------
  v({
    id: 'thr-4x5', type: 'threshold', family: 'threshold', name: '4 × 5 min threshold', load: 2,
    summary: 'The entry-level threshold session, 1 min jogs.',
    steps: [wu(12), go('Threshold', 5, 'min', 4, 4), jog(1, 'min', 4), cd(10)],
    raceFocus: ['5k', '10k', 'half', 'marathon'],
    phase: ['base', 'build'],
    howTo: T_CUE,
    why: 'Short breaks let you hold threshold for longer in total than one continuous run.',
    source: 'Daniels 2022', evidence: 'Coaching practice',
  }),
  v({
    id: 'thr-5x1km', type: 'threshold', family: 'threshold', name: '5 × 1 km cruise intervals', load: 3,
    summary: 'Daniels’ cruise intervals: 1 km at threshold, 1 min jog.',
    steps: [wu(12), go('1 km at threshold', 1, 'km', 4, 5), jog(1, 'min', 5), cd(10)],
    raceFocus: ['5k', '10k', 'half'],
    phase: ['base', 'build', 'peak'],
    howTo: T_CUE + ' Rest about 1 min for every 5 min of running.',
    why: 'Daniels’ cruise intervals pile up time at threshold pace with short rests.',
    source: 'Daniels 2022', evidence: 'Coaching practice',
  }),
  v({
    id: 'thr-10x3', type: 'threshold', family: 'threshold', name: '10 × 3 min threshold', load: 3,
    summary: 'Norwegian-style short threshold reps, 1 min jogs.',
    steps: [wu(15), go('3 min controlled threshold', 3, 'min', 4, 10), jog(1, 'min', 10), cd(10)],
    raceFocus: ['5k', '10k', 'half'],
    phase: ['base', 'build', 'peak'],
    howTo: SUB_T_CUE + ' Short reps make it tempting to go faster; don’t.',
    why: 'The Norwegian method splits threshold into short reps to bank lots of quality time at a low cost to recovery.',
    source: 'Casado 2023; Haugen 2022', evidence: 'Moderate',
  }),
  v({
    id: 'thr-5x6', type: 'threshold', family: 'threshold', name: '5 × 6 min threshold', load: 3,
    summary: 'Norwegian-style medium threshold reps, 1 min jogs.',
    steps: [wu(15), go('6 min controlled threshold', 6, 'min', 4, 5), jog(1, 'min', 5), cd(10)],
    raceFocus: ['5k', '10k', 'half', 'marathon'],
    phase: ['base', 'build', 'peak'],
    howTo: SUB_T_CUE,
    why: 'Medium threshold reps with short rests, as used by Norwegian middle- and long-distance runners.',
    source: 'Casado 2023', evidence: 'Moderate',
  }),
  v({
    id: 'thr-3x8', type: 'threshold', family: 'threshold', name: '3 × 8 min threshold', load: 3,
    summary: 'Fewer, longer reps with 2 min jogs.',
    steps: [wu(12), go('Threshold', 8, 'min', 4, 3), jog(2, 'min', 3), cd(10)],
    raceFocus: ['10k', 'half', 'marathon'],
    phase: ['base', 'build'],
    howTo: T_CUE,
    why: 'In Seiler’s study, 4 × 8 min intervals gave bigger gains than shorter, harder reps for trained athletes.',
    source: 'Seiler 2013; Daniels 2022', evidence: 'Moderate',
  }),
  v({
    id: 'thr-3x10', type: 'threshold', family: 'threshold', name: '3 × 10 min threshold', load: 3,
    summary: 'Long threshold reps, 2 min jogs.',
    steps: [wu(15), go('Threshold', 10, 'min', 4, 3), jog(2, 'min', 3), cd(10)],
    raceFocus: ['10k', 'half', 'marathon'],
    phase: ['build', 'peak'],
    howTo: SUB_T_CUE,
    why: 'Long threshold reps are a staple of Norwegian and Pfitzinger-style plans for 10 km to marathon.',
    source: 'Casado 2023; Pfitzinger 2015', evidence: 'Moderate',
  }),
  v({
    id: 'thr-2x15', type: 'threshold', family: 'threshold', name: '2 × 15 min threshold', load: 4,
    summary: 'Two long blocks, 3 min jog.',
    steps: [wu(15), go('Threshold', 15, 'min', 4, 2), jog(3, 'min', 2), cd(10)],
    raceFocus: ['10k', 'half', 'marathon'],
    phase: ['build', 'peak'],
    howTo: T_CUE + ' Long blocks feel harder than the same time in short reps.',
    why: 'Longer continuous threshold builds the ability to hold a hard pace for the half and marathon.',
    source: 'Pfitzinger 2015; Casado 2023', evidence: 'Coaching practice',
  }),
  v({
    id: 'thr-6x1mile', type: 'threshold', family: 'threshold', name: '6 × 1.6 km strength reps', load: 4,
    summary: 'Hansons strength session: just faster than marathon pace, 400 m jog.',
    steps: [wu(15), go('1.6 km, a bit faster than marathon pace', 1.6, 'km', 4, 6), jog(400, 'm', 6, '400 m easy jog'), cd(10)],
    raceFocus: ['half', 'marathon'],
    phase: ['build', 'peak'],
    howTo: 'About 6 s per km faster than goal marathon pace, around half-marathon effort. RPE 6 to 7.',
    why: 'Hansons strength workouts build long, sustained work just under threshold for the marathon.',
    source: 'Humphrey 2016', evidence: 'Coaching practice',
  }),
  v({
    id: 'thr-4x10', type: 'threshold', family: 'threshold', name: '4 × 10 min threshold', load: 4,
    summary: '40 min of threshold work, 2 min jogs.',
    steps: [wu(15), go('Controlled threshold', 10, 'min', 4, 4), jog(2, 'min', 4), cd(10)],
    raceFocus: ['10k', 'half', 'marathon'],
    phase: ['build', 'peak'],
    howTo: SUB_T_CUE,
    why: 'A big threshold dose for experienced runners; elites do 30 to 75 min of threshold intervals.',
    source: 'Haugen 2022; Casado 2023', evidence: 'Coaching practice',
    advanced: true,
  }),
  v({
    id: 'thr-2x20', type: 'threshold', family: 'threshold', name: '2 × 20 min threshold', load: 5,
    summary: 'The top end: two 20 min blocks, 3 min jog.',
    steps: [wu(15), go('Threshold', 20, 'min', 4, 2), jog(3, 'min', 2), cd(10)],
    raceFocus: ['half', 'marathon'],
    phase: ['peak'],
    howTo: T_CUE + ' Run the first block a touch conservatively.',
    why: 'Long continuous threshold work closest to half-marathon demands. Near the top of the threshold guideline (A7).',
    source: 'Pfitzinger 2015; Haugen 2022', evidence: 'Coaching practice',
    advanced: true,
  }),

  // VO2max -----------------------------------------------------------------------
  v({
    id: 'vo2-12x30-30', type: 'vo2max', family: 'vo2max', name: '12 × 30 s on / 30 s off', load: 2,
    summary: 'Billat’s 30-30s: the friendliest way into VO2max work.',
    steps: [wu(15), go('30 s fast', 30, 's', 5, 12), jog(30, 's', 12, '30 s easy jog'), cd(10)],
    raceFocus: ['mile', '5k', '10k'],
    phase: ['base', 'build'],
    howTo: 'Fast, about 3 km race effort, but relaxed. Keep jogging in the 30 s off. If the last ones slow down, stop.',
    why: 'Short on-off intervals let you spend a lot of time near VO2max with less strain than long reps.',
    source: 'Billat 2000; Billat 2001', evidence: 'Moderate',
  }),
  v({
    id: 'vo2-2x10x30-30', type: 'vo2max', family: 'vo2max', name: '2 sets of 10 × 30/30', load: 3,
    summary: 'Twenty 30-30s in two sets, 3 min between sets.',
    steps: [wu(15), go('30 s fast', 30, 's', 5, 10), jog(30, 's', 10, '30 s easy jog'), jog(3, 'min', undefined, 'Set break, easy jog'), go('30 s fast', 30, 's', 5, 10), jog(30, 's', 10, '30 s easy jog'), cd(10)],
    raceFocus: ['5k', '10k'],
    phase: ['build', 'peak'],
    howTo: 'Same effort as single 30-30s: fast and smooth, never a sprint. RPE 8.',
    why: 'Short-interval sets gave larger gains than effort-matched long intervals in well-trained endurance athletes.',
    source: 'Rønnestad 2020; Billat 2001', evidence: 'Moderate',
  }),
  v({
    id: 'vo2-4x4', type: 'vo2max', family: 'vo2max', name: '4 × 4 min hard', load: 3,
    summary: 'The Norwegian 4 × 4: 3 min jog recoveries.',
    steps: [wu(12), go('4 min hard', 4, 'min', 5, 4), jog(3, 'min', 4), cd(10)],
    raceFocus: ['5k', '10k', 'half'],
    phase: ['build', 'peak'],
    howTo: VO2_CUE,
    why: 'Helgerud’s 4 × 4 min at 90 to 95% of max heart rate raised VO2max more than steady running.',
    source: 'Helgerud 2007; Bacon 2013', evidence: 'Strong',
  }),
  v({
    id: 'vo2-5x3', type: 'vo2max', family: 'vo2max', name: '5 × 3 min hard', load: 3,
    summary: 'Daniels interval (I) session, equal jog recoveries.',
    steps: [wu(12), go('3 min hard', 3, 'min', 5, 5), jog(3, 'min', 5), cd(10)],
    raceFocus: ['5k', '10k'],
    phase: ['build', 'peak'],
    howTo: VO2_CUE,
    why: 'Daniels: 3 to 5 min reps at about 3 to 5 km pace are the core of VO2max (I) training.',
    source: 'Daniels 2022', evidence: 'Coaching practice',
  }),
  v({
    id: 'vo2-12x400', type: 'vo2max', family: 'vo2max', name: '12 × 400 m at 5 km pace', load: 4,
    summary: 'The track classic, 200 m jog recoveries.',
    steps: [wu(15), go('400 m at 5 km pace', 400, 'm', 5, 12), jog(200, 'm', 12, '200 m easy jog'), cd(10)],
    raceFocus: ['5k', '10k'],
    phase: ['build', 'peak'],
    howTo: 'At your current 5 km race pace, not faster. Short jogs keep your heart rate high. RPE 8.',
    why: 'Many short reps with short jogs accumulate time near VO2max and teach 5 km rhythm.',
    source: 'Pfitzinger 2015; Billat 2001', evidence: 'Coaching practice',
  }),
  v({
    id: 'vo2-ladder', type: 'vo2max', family: 'vo2max', name: 'Ladder 1-2-3-4-3-2-1 min', load: 4,
    summary: 'Up and down the ladder, half-time jogs.',
    steps: [
      wu(15),
      go('1 min hard', 1, 'min', 5), jog(1, 'min'),
      go('2 min hard', 2, 'min', 5), jog(1, 'min'),
      go('3 min hard', 3, 'min', 5), jog(90, 's'),
      go('4 min hard', 4, 'min', 5), jog(2, 'min'),
      go('3 min hard', 3, 'min', 5), jog(90, 's'),
      go('2 min hard', 2, 'min', 5), jog(1, 'min'),
      go('1 min hard', 1, 'min', 5),
      cd(10),
    ],
    raceFocus: ['5k', '10k'],
    phase: ['build', 'peak'],
    howTo: VO2_CUE + ' Shorter rungs can be a little quicker.',
    why: 'A ladder spreads VO2max work across rep lengths and keeps you honest on the way back down.',
    source: 'Billat 2001; Hudson 2008', evidence: 'Coaching practice',
  }),
  v({
    id: 'vo2-6x800', type: 'vo2max', family: 'vo2max', name: '6 × 800 m', load: 4,
    summary: '800s at 3 to 5 km pace, 2 to 3 min jogs.',
    steps: [wu(15), go('800 m hard', 800, 'm', 5, 6), jog(2.5, 'min', 6), cd(10)],
    raceFocus: ['5k', '10k'],
    phase: ['build', 'peak'],
    howTo: VO2_CUE,
    why: 'A classic Daniels I session: reps of 2 to 5 min with recoveries about as long.',
    source: 'Daniels 2022', evidence: 'Coaching practice',
  }),
  v({
    id: 'vo2-5x1000', type: 'vo2max', family: 'vo2max', name: '5 × 1 km', load: 4,
    summary: '1 km reps at 5 km pace, 2 to 3 min jogs.',
    steps: [wu(15), go('1 km at 5 km pace', 1, 'km', 5, 5), jog(2.5, 'min', 5), cd(10)],
    raceFocus: ['5k', '10k'],
    phase: ['build', 'peak'],
    howTo: VO2_CUE,
    why: 'A benchmark VO2max session and a good 5 km fitness check.',
    source: 'Daniels 2022; Pfitzinger 2015', evidence: 'Coaching practice',
  }),
  v({
    id: 'vo2-4x1200', type: 'vo2max', family: 'vo2max', name: '4 × 1200 m', load: 4,
    summary: 'Longer reps at 5 km pace, 3 min jogs.',
    steps: [wu(15), go('1200 m at 5 km pace', 1200, 'm', 5, 4), jog(3, 'min', 4), cd(10)],
    raceFocus: ['5k', '10k'],
    phase: ['build', 'peak'],
    howTo: VO2_CUE,
    why: 'Pfitzinger’s VO2max reps of 600 m to 1600 m, here at the long end.',
    source: 'Pfitzinger 2015', evidence: 'Coaching practice',
  }),
  v({
    id: 'vo2-6x1000', type: 'vo2max', family: 'vo2max', name: '6 × 1 km', load: 5,
    summary: 'A big VO2max dose for experienced runners.',
    steps: [wu(15), go('1 km at 5 km pace', 1, 'km', 5, 6), jog(2.5, 'min', 6), cd(10)],
    raceFocus: ['5k', '10k'],
    phase: ['peak'],
    howTo: VO2_CUE + ' Stop a rep early if pace falls away.',
    why: 'Near the top of the VO2max dose guideline (A8): keep it for experienced runners on a high-volume week.',
    source: 'Daniels 2022; Pfitzinger 2015', evidence: 'Coaching practice',
    advanced: true,
  }),

  // Race pace ----------------------------------------------------------------------
  v({
    id: '5k-10x400', type: 'racepace', family: 'racepace', name: '10 × 400 m at goal 5 km pace', load: 3,
    summary: 'Goal-pace rhythm in short pieces, 200 m jogs.',
    steps: [wu(15), go('400 m at goal 5 km pace', 400, 'm', 5, 10), jog(200, 'm', 10, '200 m easy jog'), cd(10)],
    raceFocus: ['5k'],
    phase: ['build', 'peak'],
    howTo: 'Exactly goal 5 km pace. If you can’t hit it by rep 6, the goal may be too ambitious for now.',
    why: 'Workouts get more race-specific as the race nears (C5); short reps make goal pace familiar.',
    source: 'Pfitzinger 2015; Magness 2014', evidence: 'Coaching practice',
  }),
  v({
    id: '5k-3x1600', type: 'racepace', family: 'racepace', name: '3 × 1.6 km at goal 5 km pace', load: 4,
    summary: 'Long reps at 5 km pace, 3 min jogs.',
    steps: [wu(15), go('1.6 km at goal 5 km pace', 1.6, 'km', 5, 3), jog(3, 'min', 3), cd(10)],
    raceFocus: ['5k'],
    phase: ['peak'],
    howTo: 'Goal 5 km pace, even splits. RPE 8 to 9 on the last rep.',
    why: 'Nearly the full race distance at goal pace, broken up: a strong confidence check.',
    source: 'Pfitzinger 2015', evidence: 'Coaching practice',
  }),
  v({
    id: '5k-2x2k', type: 'racepace', family: 'racepace', name: '2 × 2 km at goal 5 km pace', load: 4,
    summary: 'A final 5 km sharpener, 4 min jog.',
    steps: [wu(15), go('2 km at goal 5 km pace', 2, 'km', 5, 2), jog(4, 'min', 2), cd(10)],
    raceFocus: ['5k'],
    phase: ['peak', 'taper'],
    howTo: 'Goal 5 km pace, relaxed and controlled. 10 to 12 days before the race at the latest (E2).',
    why: 'Long goal-pace reps rehearse race rhythm and pacing.',
    source: 'Pfitzinger 2015; Magness 2014', evidence: 'Coaching practice',
  }),
  v({
    id: '10k-5x1km', type: 'racepace', family: 'racepace', name: '5 × 1 km at goal 10 km pace', load: 3,
    summary: '10 km rhythm, 1 min jogs.',
    steps: [wu(15), go('1 km at goal 10 km pace', 1, 'km', 4, 5), jog(1, 'min', 5), cd(10)],
    raceFocus: ['10k'],
    phase: ['build', 'peak'],
    howTo: 'Goal 10 km pace: hard but sustainable, RPE 7 to 8.',
    why: 'Short rests at 10 km pace build the speed endurance the race needs.',
    source: 'Pfitzinger 2015', evidence: 'Coaching practice',
  }),
  v({
    id: '10k-4x2km', type: 'racepace', family: 'racepace', name: '4 × 2 km at goal 10 km pace', load: 4,
    summary: '8 km at race pace in four pieces, 2 min jogs.',
    steps: [wu(15), go('2 km at goal 10 km pace', 2, 'km', 4, 4), jog(2, 'min', 4), cd(10)],
    raceFocus: ['10k'],
    phase: ['peak'],
    howTo: 'Goal 10 km pace, even splits. RPE 8 on the last rep.',
    why: 'Most of the race distance at goal pace: the key 10 km specific session.',
    source: 'Pfitzinger 2015; Hudson 2008', evidence: 'Coaching practice',
  }),
  v({
    id: '10k-3x3km', type: 'racepace', family: 'racepace', name: '3 × 3 km at goal 10 km pace', load: 5,
    summary: '9 km at race pace, 3 min jogs. Tough.',
    steps: [wu(15), go('3 km at goal 10 km pace', 3, 'km', 4, 3), jog(3, 'min', 3), cd(10)],
    raceFocus: ['10k'],
    phase: ['peak'],
    howTo: 'Goal 10 km pace. Only for experienced runners; stop after 2 if pace falls apart.',
    why: 'Long race-pace reps are the most specific 10 km preparation.',
    source: 'Hudson 2008; Magness 2014', evidence: 'Coaching practice',
    advanced: true,
  }),
  v({
    id: 'hm-3x2km', type: 'racepace', family: 'racepace', name: '3 × 2 km at goal half pace', load: 3,
    summary: 'Half-marathon rhythm, 2 min jogs.',
    steps: [wu(15), go('2 km at goal half pace', 2, 'km', 4, 3), jog(2, 'min', 3), cd(10)],
    raceFocus: ['half'],
    phase: ['build', 'peak'],
    howTo: 'Goal half-marathon pace: strong and controlled, RPE 7. Practise drinking if you plan to in the race.',
    why: 'Race-specific blocks make goal pace feel familiar (C5).',
    source: 'Pfitzinger 2015', evidence: 'Coaching practice',
  }),
  v({
    id: 'hm-2x5km', type: 'racepace', family: 'racepace', name: '2 × 5 km at goal half pace', load: 4,
    summary: '10 km at half pace in two blocks, 3 min jog.',
    steps: [wu(15), go('5 km at goal half pace', 5, 'km', 4, 2), jog(3, 'min', 2), cd(10)],
    raceFocus: ['half'],
    phase: ['peak'],
    howTo: 'Goal half-marathon pace, even. RPE 7 rising to 8.',
    why: 'Nearly half the race at goal pace: a confidence check 2 to 4 weeks out.',
    source: 'Pfitzinger 2015; Hudson 2008', evidence: 'Coaching practice',
  }),
  v({
    id: 'mp-3x3km', type: 'racepace', family: 'racepace', name: '3 × 3 km at marathon pace', load: 3,
    summary: 'Marathon pace blocks with 1 km easy floats.',
    steps: [wu(12), go('3 km at marathon pace', 3, 'km', 3, 3), jog(1, 'km', 3, '1 km easy'), cd(10)],
    raceFocus: ['marathon'],
    phase: ['build'],
    howTo: 'Goal marathon pace should feel steady and controlled, RPE 5 to 6. Practise gels and drinks.',
    why: 'Marathon pace has to feel automatic; blocks build it before longer continuous runs.',
    source: 'Pfitzinger 2019; Humphrey 2016', evidence: 'Coaching practice',
  }),
  v({
    id: 'mp-12km', type: 'racepace', family: 'racepace', name: '12 km at marathon pace', load: 4,
    summary: 'A continuous marathon-pace run.',
    steps: [wu(15), go('12 km at marathon pace', 12, 'km', 3), cd(10)],
    raceFocus: ['marathon'],
    phase: ['build', 'peak'],
    howTo: 'Lock into goal marathon pace from the first km. RPE 6. Fuel as on race day.',
    why: 'Pfitzinger’s marathon-pace runs build race-specific endurance and pacing.',
    source: 'Pfitzinger 2019; Humphrey 2016', evidence: 'Coaching practice',
  }),
  v({
    id: 'mp-alternations', type: 'racepace', family: 'racepace', name: '16 km alternating 1 km', load: 5,
    summary: 'Canova-style: 1 km a bit faster than marathon pace, 1 km steady, ×8.',
    steps: [wu(15), go('1 km slightly faster than marathon pace', 1, 'km', 4, 8), go('1 km steady float', 1, 'km', 3, 8), cd(10)],
    raceFocus: ['marathon', 'half'],
    phase: ['peak'],
    howTo: 'Fast km: about half-marathon pace. Float km: about 10% slower than marathon pace, never a jog. RPE 7.',
    why: 'Alternations teach the body to clear lactate while still moving at near race speed, a Canova marathon staple.',
    source: 'Magness 2014', evidence: 'Coaching practice',
    advanced: true,
  }),

  // Long run + race pace ------------------------------------------------------------
  v({
    id: 'lp-hm-finish', type: 'longpace', family: 'longpace', name: '75 min long run, last 15 at half pace', load: 3,
    summary: 'Easy long run with a fast finish.',
    steps: [easy(60, 'min', 'Easy long running'), go('Goal half-marathon pace', 15, 'min', 4)],
    raceFocus: ['half', '10k'],
    phase: ['build', 'peak'],
    howTo: 'Fully easy for 60 min, then lift to goal half pace (RPE 7). Finish strong, not spent.',
    why: 'A fast finish teaches you to hold pace on tired legs, as in the second half of the race.',
    source: 'Hudson 2008; Pfitzinger 2015', evidence: 'Coaching practice',
  }),
  v({
    id: 'lp-mp-finish-90', type: 'longpace', family: 'longpace', name: '90 min long run, last 20 at marathon pace', load: 3,
    summary: 'The first marathon-pace long run.',
    steps: [easy(70, 'min', 'Easy long running'), go('Goal marathon pace', 20, 'min', 3)],
    raceFocus: ['marathon', 'half'],
    phase: ['build'],
    howTo: 'Easy until the last 20 min, then goal marathon pace (RPE 5 to 6). Practise fuelling.',
    why: 'Half and full marathon builds need long runs with goal-pace segments (D4).',
    source: 'Pfitzinger 2019', evidence: 'Coaching practice',
  }),
  v({
    id: 'lp-progressive', type: 'longpace', family: 'longpace', name: 'Marathon progressive long run (110 min)', load: 4,
    summary: '40 easy, 40 steady, 30 at marathon pace.',
    steps: [easy(40, 'min', 'Easy'), go('Steady, about 10% slower than marathon pace', 40, 'min', 3), go('Goal marathon pace', 30, 'min', 3)],
    raceFocus: ['marathon'],
    phase: ['build', 'peak'],
    howTo: 'Three gears: easy (RPE 3), steady (RPE 5), marathon pace (RPE 6). Gradual changes, no surges.',
    why: 'Canova’s progressive long runs build marathon endurance by finishing at race pace on tired legs.',
    source: 'Magness 2014; Pfitzinger 2019', evidence: 'Coaching practice',
  }),
  v({
    id: 'lp-mp-2x5km', type: 'longpace', family: 'longpace', name: '2 h long run with 2 × 5 km at marathon pace', load: 4,
    summary: 'Marathon-pace blocks inside a long run.',
    steps: [easy(45, 'min', 'Easy long running'), go('5 km at marathon pace', 5, 'km', 3), easy(10, 'min', 'Easy'), go('5 km at marathon pace', 5, 'km', 3), easy(10, 'min', 'Easy')],
    raceFocus: ['marathon'],
    phase: ['build', 'peak'],
    howTo: 'Goal marathon pace for each 5 km block, easy between. Fuel every 30 to 45 min.',
    why: 'Splitting marathon pace into blocks lets you run more of it at a lower cost.',
    source: 'Pfitzinger 2019; Hudson 2008', evidence: 'Coaching practice',
  }),
  v({
    id: 'lp-mp-16km', type: 'longpace', family: 'longpace', name: '26 km long run with 16 km at marathon pace', load: 5,
    summary: 'The big one: Pfitzinger’s marathon-pace long run.',
    steps: [easy(10, 'km', 'Easy long running'), go('16 km at marathon pace', 16, 'km', 3)],
    raceFocus: ['marathon'],
    phase: ['peak'],
    howTo: 'Easy for 10 km, then goal marathon pace for 16 km. Race-day kit, breakfast and fuel. At least 3 weeks before the race.',
    why: 'The most race-specific marathon session. Very demanding: give it two easy days after.',
    source: 'Pfitzinger 2019', evidence: 'Coaching practice',
    advanced: true,
  }),

  // Long runs ---------------------------------------------------------------------
  v({
    id: 'long-60', type: 'long', family: 'long', name: 'Easy long run 60 min', load: 2,
    summary: 'A first long run.',
    steps: [easy(60, 'min', 'Easy long running')],
    phase: ['base', 'build', 'peak', 'taper'],
    howTo: EASY_CUE + ' Walk breaks are fine.',
    why: 'The long run builds endurance, and it is the run you never rush.',
    source: 'Pfitzinger 2015; Haugen 2022', evidence: 'Coaching practice',
  }),
  v({
    id: 'long-90', type: 'long', family: 'long', name: 'Easy long run 90 min', load: 3,
    summary: 'The standard long run for 10 km and half builds.',
    steps: [easy(90, 'min', 'Easy long running')],
    phase: ['base', 'build', 'peak'],
    howTo: EASY_CUE + ' Bring water and fuel past 90 min (D6).',
    why: 'Runs of 90 min and more push endurance adaptations such as fat use and muscle glycogen storage.',
    source: 'Pfitzinger 2019', evidence: 'Coaching practice',
  }),
  v({
    id: 'long-progression', type: 'long', family: 'progression', name: '90 min progression long run', load: 3,
    summary: 'Easy long run, last 20 min at a steady effort.',
    steps: [easy(70, 'min', 'Easy long running'), go('Steady', 20, 'min', 3)],
    raceFocus: ['10k', 'half', 'marathon'],
    phase: ['build'],
    howTo: 'Easy, then gradually lift to a steady effort (RPE 5 to 6) for the last 20 min. Never race it.',
    why: 'Finishing a long run a little faster adds stimulus without a separate hard day.',
    source: 'Pfitzinger 2019; Magness 2014', evidence: 'Coaching practice',
  }),
  v({
    id: 'long-120', type: 'long', family: 'long', name: 'Easy long run 2 h', load: 4,
    summary: 'A big long run for half and full marathon builds.',
    steps: [easy(120, 'min', 'Easy long running')],
    raceFocus: ['half', 'marathon'],
    phase: ['build', 'peak'],
    howTo: EASY_CUE + ' Fuel every 30 to 45 min.',
    why: 'Long runs of 2 h prepare legs and fuelling for the half and full marathon.',
    source: 'Pfitzinger 2019', evidence: 'Coaching practice',
  }),
  v({
    id: 'long-150', type: 'long', family: 'long', name: 'Easy long run 2.5 h', load: 5,
    summary: 'Marathon-build long run. Near the 3 h cap (D3).',
    steps: [easy(150, 'min', 'Easy long running')],
    raceFocus: ['marathon'],
    phase: ['build', 'peak'],
    howTo: EASY_CUE + ' Fuel every 30 to 45 min. Slower is fine.',
    why: 'Marathon builds include a few long runs of 28 to 35 km (D5); beyond about 3 h the cost outweighs the gain.',
    source: 'Pfitzinger 2019; Humphrey 2016', evidence: 'Coaching practice',
    advanced: true,
  }),

  // Time trials -------------------------------------------------------------------
  v({
    id: 'tt-mile', type: 'timetrial', family: 'timetrial', name: 'Mile time trial', load: 3,
    summary: '1.6 km all-out, after a full warm-up.',
    steps: [wu(15), go('Mile, even effort', 1.6, 'km', 5), cd(10)],
    raceFocus: ['mile', '5k'],
    phase: ['build', 'peak'],
    howTo: 'Warm up with a few strides. Run the first lap controlled, push the last. RPE 9 to 10 at the end.',
    why: 'A short test sets training paces and shows progress without much recovery cost.',
    source: 'Daniels 2022', evidence: 'Coaching practice',
  }),
  v({
    id: 'tt-5k', type: 'timetrial', family: 'timetrial', name: '5 km time trial', load: 4,
    summary: 'The classic fitness check.',
    steps: [wu(15), go('5 km, even effort', 5, 'km', 5), cd(10)],
    raceFocus: ['5k', '10k', 'half', 'marathon'],
    phase: ['build', 'peak'],
    howTo: 'Even pace: the first km should feel almost too easy. RPE 9 by the end. A parkrun works well.',
    why: 'A 5 km result sets realistic paces for every other workout (Daniels’ VDOT).',
    source: 'Daniels 2022', evidence: 'Coaching practice',
  }),
  v({
    id: 'tt-10k', type: 'timetrial', family: 'timetrial', name: '10 km time trial', load: 5,
    summary: 'A long test for 10 km to marathon runners.',
    steps: [wu(15), go('10 km, even effort', 10, 'km', 5), cd(10)],
    raceFocus: ['10k', 'half', 'marathon'],
    phase: ['peak'],
    howTo: 'Even pace, slightly conservative first half. Treat it like a race: easy days before and after.',
    why: 'A 10 km effort is a strong predictor of half and marathon fitness.',
    source: 'Daniels 2022', evidence: 'Coaching practice',
  }),
];

const BY_ID = new Map(WORKOUT_LIBRARY.map((w) => [w.id, w]));

const byLoad = (a: WorkoutVariant, b: WorkoutVariant) => a.load - b.load || a.approxMinutes - b.approxMinutes;

/** Library variations for a workout type, gentlest first. */
export function variantsFor(type: WorkoutType): WorkoutVariant[] {
  return WORKOUT_LIBRARY.filter((w) => w.type === type).sort(byLoad);
}

/** Library variations in one family (e.g. 'speed' or 'fartlek'), gentlest first. */
export function variantsForFamily(family: WorkoutFamily): WorkoutVariant[] {
  return WORKOUT_LIBRARY.filter((w) => w.family === family).sort(byLoad);
}

/** Variations aimed at a race distance, gentlest first. */
export function variantsForRace(race: RaceFocus): WorkoutVariant[] {
  return WORKOUT_LIBRARY.filter((w) => w.raceFocus?.includes(race)).sort(byLoad);
}

export function variantById(id: string): WorkoutVariant | undefined {
  return BY_ID.get(id);
}

// Custom workouts ---------------------------------------------------------------

export type CustomUnit = 'min' | 's' | 'km' | 'm';

export interface CustomBlock {
  reps: number;
  work: { value: number; unit: CustomUnit };
  recover?: { value: number; unit: CustomUnit };
  intensity: Intensity;
}

export interface CustomWorkoutInput {
  type: WorkoutType;
  name: string;
  blocks: CustomBlock[];
  warmupMin?: number;
  cooldownMin?: number;
}

/** Types that count as quality sessions and so need a warm-up and cool-down (A6). */
const QUALITY_TYPES: WorkoutType[] = ['hills', 'tempo', 'threshold', 'intervals', 'vo2max', 'racepace', 'timetrial'];

const FAMILY_OF: Record<WorkoutType, WorkoutFamily> = {
  easy: 'easy', long: 'long', runwalk: 'runwalk', strides: 'strides', hills: 'hills', tempo: 'tempo',
  threshold: 'threshold', intervals: 'fartlek', vo2max: 'vo2max', racepace: 'racepace', longpace: 'longpace',
  timetrial: 'timetrial', showup: 'showup',
};

const EFFORT_LABEL: Record<Intensity, string> = {
  1: 'Very easy',
  2: 'Easy',
  3: 'Steady',
  4: 'Threshold / race pace',
  5: 'Hard',
};

const clampInt = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));

function hashId(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/**
 * Builds a runner's own workout as a WorkoutVariant inside a type.
 * Quality types (hills, tempo, threshold, intervals, VO2max, race pace, time trial) always get a
 * warm-up and cool-down of 10 to 15 min (A6; default 12 and 10); other types only if asked.
 * Load and XP come from estimateLoad (time at each intensity), so harder sessions earn more XP.
 * The id is stable for the same input.
 */
export function buildCustomVariant(input: CustomWorkoutInput): WorkoutVariant {
  const quality = QUALITY_TYPES.includes(input.type);
  const walkBreaks = input.type === 'runwalk';
  const steps: WorkoutStep[] = [];
  const warm = quality ? clampInt(input.warmupMin ?? 12, 10, 15) : Math.max(0, Math.round(input.warmupMin ?? 0));
  const cool = quality ? clampInt(input.cooldownMin ?? 10, 10, 15) : Math.max(0, Math.round(input.cooldownMin ?? 0));
  if (warm > 0) steps.push(walkBreaks ? walk(warm, 'min', undefined, 'Brisk walk') : wu(warm));
  for (const b of input.blocks) {
    const reps = clampInt(b.reps, 1, 50);
    if (b.work.value <= 0) continue;
    steps.push(go(EFFORT_LABEL[b.intensity], b.work.value, b.work.unit, b.intensity, reps));
    if (b.recover && b.recover.value > 0) {
      steps.push(walkBreaks ? walk(b.recover.value, b.recover.unit, reps) : jog(b.recover.value, b.recover.unit, reps));
    }
  }
  if (cool > 0) steps.push(walkBreaks ? walk(cool, 'min', undefined, 'Easy walk') : cd(cool));
  const { load } = estimateLoad(steps);
  const name = input.name.trim() || 'My workout';
  const top = Math.max(1, ...input.blocks.map((b) => b.intensity)) as Intensity;
  return {
    id: 'custom-' + input.type + '-' + hashId(JSON.stringify([input.type, name, input.blocks, warm, cool])),
    type: input.type,
    family: 'custom',
    name,
    summary: 'Your own ' + FAMILY_LABELS[FAMILY_OF[input.type]].toLowerCase() + ' session.',
    load,
    xpMultiplier: XP_MULTIPLIER[load],
    steps,
    approxMinutes: variantMinutes(steps),
    howTo: top >= 4 ? 'Warm up fully, keep reps even and stop a rep early if form breaks.' : EASY_CUE,
    why: 'You built this one. The running rules still check it against the rest of your week.',
    source: 'Your design',
    evidence: 'Coaching practice',
    custom: true,
  };
}
