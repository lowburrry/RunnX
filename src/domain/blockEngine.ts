/**
 * Block engine: what a training block looks like on the way to a race or time
 * goal, what each phase is for, and which sessions suit each week. It only
 * suggests: the runner adds what they like, and the guardrails check it.
 *
 * Phase shape and session choices follow Pfitzinger, Hudson, Daniels, Canova
 * and Haugen 2022. Research notes: review-blocks.md.
 */
import { CATALOG, MIN_EASY_KM, buildSteps, expandSteps, stepSeconds } from './catalog';
import { DAY_LONG, DAY_SHORT, addDays, daysBetween, mondayOf, prettyDate, weekday } from './dates';
import { MIN_BLOCK_WEEKS, isHard, isLong, judgeChange, longShare, longestBefore, minutesOf, safeRange, typesFor, type CheckInput, type Verdict } from './guardrails';
import { mileageWeeks, minPerKm, type MileageInput } from './mileage';
import { addWorkout, rangeOfSteps, sizesFor, type Sizing, type VariantPick } from './planEngine';
import { RACE_KM, parseDuration } from './raceReview';
import type { FinishedRun, Goal, PhaseName, Plan, PlannedWorkout, RaceDistance, Range, Runner, Week, WorkoutStep, WorkoutType } from './types';
import { variantById, type WorkoutVariant } from './workoutLibrary';

export type Race = NonNullable<Goal['race']>;

export const DISTANCES: { id: RaceDistance; label: string; long: string }[] = [
  { id: '5k', label: '5K', long: '5K' },
  { id: '10k', label: '10K', long: '10K' },
  { id: 'half', label: 'Half', long: 'half marathon' },
  { id: 'marathon', label: 'Marathon', long: 'marathon' },
];
export const distanceName = (d: RaceDistance) => DISTANCES.find((x) => x.id === d)!.long;
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

export function challengeName(race: Race): string {
  return race.name?.trim() || `${capital(distanceName(race.distance))} ${race.kind === 'race' ? 'race' : 'time goal'}`;
}

/** "Sun 5 Apr", with the year when it isn't this one. */
export function dayAndDate(iso: string, today: string): string {
  return `${DAY_SHORT[weekday(iso)]} ${prettyDate(iso)}${iso.slice(0, 4) === today.slice(0, 4) ? '' : ` ${iso.slice(0, 4)}`}`;
}

// The block -------------------------------------------------------------------

export interface Block {
  race: Race;
  name: string;
  /** Week indexes in the plan; end is the week of the race. */
  start: number;
  end: number;
  weeks: Week[];
  phases: { name: PhaseName; startWeek: number; endWeek: number }[];
  status: 'before' | 'running' | 'raceday' | 'after';
  daysToGo: number;
  /** The plan's current week, held inside the block. */
  current: number;
  phase: PhaseName;
  raceWorkout?: PlannedWorkout;
  raceRun?: FinishedRun;
}

/** The block behind the runner's challenge, or null for habit runners. */
export function blockOf(plan: Plan | null, race: Race | undefined, runs: FinishedRun[], today: string): Block | null {
  if (!plan || !race) return null;
  const monday = mondayOf(race.date);
  const end = plan.weeks.find((w) => w.startDate === monday)?.index;
  if (end === undefined) return null;
  const start = Math.min(plan.blockStart ?? 0, end);
  const weeks = plan.weeks.slice(start, end + 1);
  const phases: Block['phases'] = [];
  for (const w of weeks) {
    const last = phases.at(-1);
    if (last?.name === w.phase) last.endWeek = w.index;
    else phases.push({ name: w.phase, startWeek: w.index, endWeek: w.index });
  }
  const raceWorkout = plan.workouts.find((w) => w.type === 'timetrial' && w.date === race.date)
    ?? plan.workouts.find((w) => w.type === 'timetrial' && w.movedFrom === race.date);
  const raceRun = runs.find((r) => r.id === raceWorkout?.finishedRunId) ?? runs.find((r) => r.date === race.date && r.isRace);
  const status = race.date < today || raceRun ? 'after' : race.date === today ? 'raceday' : weeks[0].startDate > today ? 'before' : 'running';
  const now = plan.weeks.filter((w) => w.startDate <= today).length - 1;
  const current = Math.min(end, Math.max(start, now));
  return { race, name: challengeName(race), start, end, weeks, phases, status, daysToGo: Math.max(0, daysBetween(today, race.date)), current, phase: plan.weeks[current].phase, raceWorkout, raceRun };
}

export const inBlock = (block: Block | null, weekIndex: number) => !!block && weekIndex >= block.start && weekIndex <= block.end;

export interface PhaseInfo {
  label: string;
  color: string;
  icon: string;
  line: string;
  why: string;
  sessions: Record<RaceDistance, string>;
  sure: string;
}

export const PHASES: Record<PhaseName, PhaseInfo> = {
  base: {
    label: 'Base', color: '#22C55E', icon: 'leaf',
    line: 'Easy running, a little more each week.',
    why: 'Easy running grows your engine and toughens your legs, so the faster work later lands on solid ground. It’s the longest phase when you have time, and extra weeks always go here.',
    sessions: {
      '5k': 'Easy runs, a relaxed long run, short pickups and one gentle tempo.',
      '10k': 'Easy runs, a steadily longer long run, pickups and one gentle tempo.',
      half: 'Easy runs, a steadily longer long run and one gentle or steady tempo.',
      marathon: 'Lots of easy running, a growing long run and one steady run.',
    },
    sure: 'Nearly every proven coach and top runner starts this way. How long it should last is a coaching call.',
  },
  build: {
    label: 'Build', color: '#3B82F6', icon: 'trending-up',
    line: 'Add faster sessions on top of your easy running.',
    why: 'Now your legs can take harder work. Threshold and interval sessions raise the pace you can hold, while easy runs still make up most of the week.',
    sessions: {
      '5k': 'Short hard intervals one week, threshold the next, with easy running around them.',
      '10k': 'Threshold repeats, longer intervals and a weekly long run.',
      half: 'Longer threshold blocks, a first taste of goal pace, and long runs with a faster finish.',
      marathon: 'Threshold blocks, marathon-pace runs and longer long runs.',
    },
    sure: 'Threshold and interval training clearly work. The best order and mix is still debated.',
  },
  peak: {
    label: 'Peak', color: '#F97316', icon: 'flame',
    line: 'Sessions that look like your race.',
    why: 'Your body gets good at exactly what you practise. These weeks rehearse your goal pace and hold your biggest training, close enough to race day to count.',
    sessions: {
      '5k': 'Repeats at your goal 5K pace, with a few faster intervals.',
      '10k': 'Kilometre repeats at goal 10K pace, plus some threshold.',
      half: 'Goal-pace blocks and long runs that finish at goal pace.',
      marathon: 'Long runs with marathon pace inside, and practice with race fuel.',
    },
    sure: 'Top runners train this way, and it fits how the body adapts. Few studies compare it head to head.',
  },
  taper: {
    label: 'Taper', color: '#A855F7', icon: 'sparkles',
    line: 'Run less, stay sharp, arrive fresh.',
    why: 'You don’t lose fitness in a week or two, but you do lose tiredness. Cut how far you run by about half, and keep a little pace so your legs stay awake.',
    sessions: {
      '5k': 'Short easy runs and one small goal-pace session, 3 to 5 days before.',
      '10k': 'Short easy runs and one small sharpener, 3 to 5 days before.',
      half: 'Shorter runs, a little goal pace, then a very easy last few days.',
      marathon: 'A shorter long run, a little marathon pace, then plenty of rest.',
    },
    sure: 'The best-tested phase: many studies agree on cutting distance by about 40 to 60% while keeping some pace.',
  },
};

/** What a week is for, in a line. Runners who aren't doing faster sessions yet hear about easy running only. */
export function weekFocus(block: Block, weekIndex: number, easyOnly: boolean): string {
  const { race, end, start } = block;
  const week = block.weeks[weekIndex - start];
  if (weekIndex === end) return `${race.kind === 'race' ? 'Race' : 'Test'} on ${DAY_LONG[weekday(race.date)]}. Keep it short and easy until then.`;
  if (week.phase === 'taper') return easyOnly ? 'Run about half as much, and rest up.' : 'Run about half as much. Keep one short, quick session.';
  if (week.isRecovery) return 'A lighter week, so the work can sink in.';
  if (weekIndex === start) return 'Settle in. Mostly easy running this week.';
  if (easyOnly) return week.phase === 'base' ? 'All easy. Walk breaks are welcome.' : week.phase === 'build' ? 'Still easy, just a little further each week.' : 'Your longest easy runs. You’re nearly there.';
  if (week.phase === 'base') return 'Easy running first. One gentle tempo at most.';
  if (week.phase === 'build') return weekIndex > 0 && block.weeks[weekIndex - start - 1]?.phase === 'base' ? 'Time to add something faster, once your easy runs are in.' : 'One or two faster sessions, with easy days between.';
  return weekIndex === lastOf(block, 'peak') ? 'Your biggest week. After this, you rest up.' : 'Practise your goal pace.';
}
const lastOf = (block: Block, name: PhaseName) => block.phases.find((p) => p.name === name)?.endWeek;

// Volume ------------------------------------------------------------------------

/** Minutes at a hard effort inside a session's steps. */
export function hardMinutes(steps: WorkoutStep[]): number {
  return expandSteps(steps)
    .filter((s) => s.intensity >= 3)
    .reduce((t, s) => t + stepSeconds(s, s.intensity >= 4 ? 300 : 330) / 60, 0);
}

export interface WeekLoad {
  easy: number;
  hard: number;
  /** The race sits on top of the week's training. */
  race: boolean;
  ran: boolean;
}

/** Minutes per week, split into easy and hard: what was run in past weeks, what's planned from now on. */
export function weekLoad(plan: Plan, runs: FinishedRun[], week: Week, today: string, perKm: number): WeekLoad {
  const end = addDays(week.startDate, 6);
  const planned = plan.workouts.filter((w) => w.weekIndex === week.index);
  const race = planned.some((w) => w.type === 'timetrial');
  const training = planned.filter((w) => w.type !== 'timetrial');
  const races = planned.filter((w) => w.type === 'timetrial');
  const done = runs.filter((r) => r.date >= week.startDate && r.date <= end && !races.some((w) => w.finishedRunId === r.id || (r.isRace && w.date === r.date)));
  const ran = end < today;
  const open = ran ? [] : training.filter((w) => !w.finishedRunId && w.date >= today);
  const total = done.reduce((t, r) => t + r.durationMin, 0) + open.reduce((t, w) => t + minutesOf(w, perKm), 0);
  const hardDone = done.reduce((t, r) => {
    const w = training.find((w) => w.finishedRunId === r.id);
    return t + (w ? Math.min(r.durationMin, hardMinutes(w.steps)) : 0);
  }, 0);
  const hard = Math.round(Math.min(total, hardDone + open.reduce((t, w) => t + Math.min(minutesOf(w, perKm), hardMinutes(w.steps)), 0)));
  return { easy: Math.round(total) - hard, hard, race, ran };
}

/** Longest long run worth building to, in minutes. */
const LONG_CAP: Record<RaceDistance, Record<Runner['experience'], number>> = {
  '5k': { none: 45, some: 75, lots: 100 },
  '10k': { none: 60, some: 95, lots: 120 },
  half: { none: 100, some: 125, lots: 145 },
  marathon: { none: 155, some: 165, lots: 180 },
};
const PHASE_CAP: Record<PhaseName, number> = { base: 0.7, build: 0.9, peak: 1, taper: 1 };
/** Inside the 10% single-run limit, with a little room to spare. */
const LONG_GROWTH = 1.08;
const START_MINUTES = 30;

export interface TypicalWeek {
  /** Longest run, in minutes. 0 in the week of the race. */
  long: number;
  /** All training, in minutes. */
  total: number;
}

type Frame = Pick<Week, 'index' | 'phase' | 'isRecovery'>;

/** What each week of the plan typically comes to, in km (see mileage.ts). Empty for runners who train by time. */
export const weekAims = (input: MileageInput): Map<number, number> =>
  new Map(mileageWeeks(input).flatMap((w) => (w.index !== undefined && w.aim ? [[w.index, w.aim] as const] : [])));

/** A typical shape for each week from now to the race: how a block like this usually grows, eases and tapers. */
export function typicalWeeks(weeks: Frame[], from: number, distance: RaceDistance, sizing: Sizing, runsPerWeek: number, longestMin: number, aims: Map<number, number>): Map<number, TypicalWeek> {
  const none = sizing.experience === 'none';
  const perKm = minPerKm(sizing);
  const sizes = sizesFor(sizing);
  const stated = none ? START_MINUTES : sizes.long.max * perKm;
  const first = longestMin <= 0 ? stated : none ? Math.min(stated, longestMin * 1.1) : longestMin * LONG_GROWTH;
  const week0 = none ? runsPerWeek * 27 : sizes.weeklyKm * perKm;
  const cap = LONG_CAP[distance][sizing.experience];
  const raceWeek = weeks.at(-1)?.index;
  const tapers = weeks.filter((w) => w.phase === 'taper').length;
  const out = new Map<number, TypicalWeek>();
  let best = first;
  let held = 0;
  let peak = week0;
  for (const w of weeks) {
    if (w.phase === 'taper') {
      const total = (aims.get(w.index) ?? 0) * perKm || peak * (w.index === raceWeek ? (tapers > 1 ? 0.4 : 0.5) : 0.6);
      out.set(w.index, { long: w.index === raceWeek ? 0 : Math.min(best * 0.65, total * 0.5), total });
      continue;
    }
    const ceiling = Math.max(first, cap * PHASE_CAP[w.phase]);
    const aim = aims.get(w.index);
    const share = aim && !w.isRecovery ? Math.max(aim * longShare(runsPerWeek, aim, w.phase, distance) * perKm, Math.min(first, START_MINUTES)) : Infinity;
    // Weeks already run don't hold back what the runner can do now.
    const reach = w.index <= from ? first : w.isRecovery ? best : Math.min(ceiling, best * LONG_GROWTH);
    const grown = Math.min(share, reach);
    held = grown > best || w.index <= from ? 0 : held + 1;
    best = grown;
    const long = w.isRecovery ? Math.min(best * 0.8, aim ? aim * longShare(runsPerWeek, aim, w.phase, distance) * perKm : Infinity) : held % 2 === 1 && w.phase === 'base' ? best * 0.85 : best;
    const total = aim ? aim * perKm : week0 * Math.min(1.5, 1 + (best / first - 1) * 0.6) * (w.isRecovery ? 0.75 : 1);
    peak = Math.max(peak, total);
    out.set(w.index, { long, total });
  }
  return out;
}

// Suggested sessions --------------------------------------------------------------

/** Two strands of key sessions per phase, each from gentle to demanding. Weeks alternate between them. */
const KEYS: Record<PhaseName, Record<RaceDistance, [string[], string[]]>> = {
  base: {
    '5k': [['tempo-15', 'prog-40'], ['hills-sprints-8x10s', 'hills-8x60s']],
    '10k': [['tempo-15', 'prog-40', 'tempo-30-steady'], ['hills-sprints-8x10s', 'hills-8x60s']],
    half: [['tempo-15', 'prog-40', 'tempo-30-steady'], ['hills-sprints-8x10s', 'hills-8x60s']],
    marathon: [['tempo-15', 'prog-40', 'tempo-30-steady'], ['hills-sprints-8x10s', 'hills-8x60s']],
  },
  build: {
    '5k': [['vo2-12x30-30', 'fartlek-pyramid', 'vo2-5x3', 'vo2-4x4', 'vo2-12x400', 'vo2-6x800'], ['thr-4x5', 'thr-10x3', 'thr-5x1km', 'tempo-20', 'thr-5x6']],
    '10k': [['thr-4x5', 'thr-5x1km', 'thr-3x8', 'thr-5x6', 'thr-3x10'], ['fartlek-6x2', 'vo2-5x3', 'vo2-4x4', '10k-5x1km', 'vo2-6x800']],
    half: [['thr-4x5', 'thr-3x8', 'thr-5x6', 'thr-3x10', 'thr-2x15', 'thr-6x1mile'], ['fartlek-6x2', 'tempo-20', 'hm-3x2km', 'vo2-4x4', 'tempo-40-steady']],
    marathon: [['thr-4x5', 'thr-3x8', 'thr-5x6', 'thr-3x10', 'thr-2x15'], ['tempo-30-steady', 'mp-3x3km', 'tempo-40-steady', 'prog-60-thirds', 'mp-12km']],
  },
  peak: {
    '5k': [['5k-10x400', '5k-3x1600', '5k-2x2k'], ['speed-8x200', 'thr-5x1km', 'vo2-5x1000', 'speed-12x200', 'vo2-6x1000']],
    '10k': [['10k-5x1km', '10k-4x2km', '10k-3x3km'], ['thr-5x1km', 'thr-5x6', 'vo2-5x1000', 'thr-3x10']],
    half: [['hm-3x2km', 'hm-2x5km'], ['thr-5x6', 'thr-3x10', 'tempo-40-steady', 'thr-4x10', 'thr-2x20']],
    marathon: [['mp-3x3km', 'mp-12km', 'mp-alternations'], ['thr-5x6', 'thr-3x10', 'tempo-40-steady', 'thr-4x10']],
  },
  taper: {
    '5k': [['vo2-12x30-30', '5k-2x2k'], []],
    '10k': [['vo2-12x30-30', 'thr-4x5', '10k-5x1km'], []],
    half: [['vo2-12x30-30', 'thr-4x5', 'hm-3x2km'], []],
    marathon: [['vo2-12x30-30', 'thr-4x5', 'mp-3x3km'], []],
  },
};
/** Stands in when a runner hasn't opened the usual sessions of a phase yet. */
const FIRST_FASTER = ['tempo-15', 'prog-40', 'tempo-20'];
const RUN_WALK = ['rw-30s-90s', 'rw-60s-90s', 'rw-3-1', 'rw-5-1'];
const STEADY_LONG = ['long-60', 'long-90', 'long-progression', 'long-120', 'long-150'];
const PACE_LONG: Record<RaceDistance, string[]> = {
  '5k': [],
  '10k': ['lp-hm-finish'],
  half: ['lp-hm-finish', 'lp-mp-finish-90'],
  marathon: ['lp-mp-finish-90', 'lp-progressive', 'lp-mp-2x5km', 'lp-mp-16km'],
};
const EASY = ['easy-recovery-25', 'easy-30', 'easy-45', 'easy-60'];

const MAX_LOAD: Record<Runner['experience'], number> = { none: 2, some: 4, lots: 5 };
/** Share of the week's minutes to spend at a hard effort: a bit under the 25% limit. */
const HARD_SHARE = 0.22;

export interface Idea {
  id: string;
  role: 'long' | 'easy' | 'key';
  type: WorkoutType;
  title: string;
  minutes: string;
  /** Why it fits this week. */
  reason: string;
  /** The session of the same kind it moves on from. */
  after?: string;
  /** The library session; without one it's a run sized for the runner. */
  variant?: WorkoutVariant;
  range: Range;
}

const pickOf = (v: WorkoutVariant): VariantPick => ({ id: v.id, name: v.name, summary: v.summary, steps: v.steps, xpMultiplier: v.xpMultiplier });

function keyReason(type: WorkoutType, phase: PhaseName, distance: RaceDistance): string {
  const race = distanceName(distance);
  if (phase === 'taper') return 'Small and sharp. Keeps your legs awake while you rest up.';
  switch (type) {
    case 'hills':
      return 'Builds strong legs, with less pounding than flat speed work.';
    case 'tempo':
      return phase === 'base' ? 'A gentle first step up from easy running, before the harder weeks.' : `Steady, controlled running that makes your ${race} pace feel calmer.`;
    case 'threshold':
      return distance === '5k' || distance === '10k' ? 'Raises the pace you can hold before your legs start to burn.' : `The most useful kind of faster running for a ${race}.`;
    case 'vo2max':
      return distance === '5k' ? 'Lifts your top gear, which a 5K leans on more than any longer race.' : 'Lifts your top gear, so race pace sits further below it.';
    case 'intervals':
      return phase === 'peak' ? 'Quick and short, so goal pace feels slower by comparison.' : 'Changes of pace by feel. A friendly way into faster running.';
    default:
      return `Practises your goal ${race} pace, so it feels familiar on the day.`;
  }
}

function longReason(week: Frame, distance: RaceDistance, pace: boolean, change: number): string {
  if (week.phase === 'taper') return 'Shorter than you’re used to. Enough to stay in rhythm.';
  if (week.isRecovery) return 'A shorter long run, because this is your lighter week.';
  if (pace) return 'Goal pace on tired legs, just like the last part of your race.';
  if (distance === '5k') return week.phase === 'peak' ? 'Keeps your engine topped up while the fast work peaks.' : 'Going further than 5K, slowly, makes 5K feel short.';
  if (week.phase === 'base') return change > 0 ? 'A little longer than before. This is what the whole block stands on.' : change < 0 ? 'A touch shorter this week. Ups and downs help your legs keep up.' : 'Slow and relaxed. This is what the whole block stands on.';
  return `Gets your legs used to the time a ${distanceName(distance)} takes.`;
}

const halfDown = (n: number) => Math.max(1, Math.floor(n * 2) / 2);
/** A range whose top end is a number of minutes. */
function sized(minutes: number, unit: Range['unit'], perKm: number): Range {
  if (unit === 'min') {
    const max = Math.max(15, Math.floor(minutes / 5) * 5);
    return { min: Math.max(10, max - 10), max, unit };
  }
  const max = halfDown(minutes / perKm);
  return { min: Math.min(max, halfDown((minutes * 0.92) / perKm)), max, unit };
}
const rangeText = (r: Range) => (r.min === r.max ? `${r.min} ${r.unit}` : `${r.min}–${r.max} ${r.unit}`);

export interface IdeasInput {
  weeks: Week[];
  race: Race;
  sizing: Sizing;
  runsPerWeek: number;
  stage: number;
  /** The week the runner is in. */
  from: number;
  /** Longest run they can lean on right now, in minutes. 0 when nothing is known. */
  longestMin: number;
  /** What each week typically comes to, in km. */
  aims: Map<number, number>;
  canJog10?: boolean;
}

/** Two to four sessions for every week of a block, walking through it in order so they build on each other. */
export function suggestBlock({ weeks, race, sizing, runsPerWeek, stage, from, longestMin, aims, canJog10 }: IdeasInput): Map<number, Idea[]> {
  const { distance } = race;
  const none = sizing.experience === 'none';
  const perKm = minPerKm(sizing);
  const typical = typicalWeeks(weeks, from, distance, sizing, runsPerWeek, longestMin, aims);
  const open = new Set(typesFor(stage, sizing.experience));
  const lastUsed = new Map<string, number>();
  const lastOfStrand = new Map<string, WorkoutVariant>();
  const out = new Map<number, Idea[]>();
  const raceWeek = weeks.at(-1)?.index ?? 0;
  let paceNext = distance === 'half' || distance === 'marathon';
  let turn = 0;

  const allowed = (id: string): WorkoutVariant | null => {
    const v = variantById(id);
    if (!v || !open.has(v.type) || v.load > MAX_LOAD[sizing.experience]) return null;
    return v.advanced && sizing.experience !== 'lots' ? null : v;
  };
  /** The session nearest to where the runner is in the phase, leaving out what they did in the last two weeks if it can. */
  const choose = (ladder: string[], week: number, progress: number, fits: (v: WorkoutVariant) => boolean): WorkoutVariant | undefined => {
    const options = ladder.map(allowed).filter((v): v is WorkoutVariant => !!v && fits(v));
    const score = (v: WorkoutVariant, i: number) => {
      const ago = week - (lastUsed.get(v.id) ?? -99);
      return Math.abs(i / Math.max(1, options.length - 1) - progress) + (ago === 1 ? 2 : ago === 2 ? 0.6 : 0);
    };
    return options.map((v, i) => ({ v, s: score(v, i) })).sort((a, b) => a.s - b.s)[0]?.v;
  };
  const library = (v: WorkoutVariant, role: Idea['role'], reason: string, week: number, strand: string): Idea => {
    const before = lastOfStrand.get(strand);
    lastUsed.set(v.id, week);
    lastOfStrand.set(strand, v);
    return { id: v.id, role, type: v.type, title: v.name, minutes: `${v.approxMinutes} min`, reason, after: before && before.id !== v.id && before.approxMinutes <= v.approxMinutes && before.load <= v.load ? before.name : undefined, variant: v, range: rangeOfSteps(v.steps) };
  };
  const own = (type: WorkoutType, role: Idea['role'], minutes: number, reason: string, title = CATALOG[type].label): Idea => {
    const range = sized(minutes, none ? 'min' : 'km', perKm);
    return { id: `${type}-sized`, role, type, title, minutes: rangeText(range), reason, range };
  };

  weeks.forEach((w, n) => {
    const t = typical.get(w.index)!;
    const before = n > 0 ? typical.get(w.index - 1)!.long : 0;
    const phase = weeks.filter((x) => x.phase === w.phase);
    const progress = w.isRecovery ? 0 : phase.length > 1 ? phase.indexOf(w) / (phase.length - 1) : 0.5;
    const ideas: Idea[] = [];
    let hardLeft = t.total * HARD_SHARE;
    const isRaceWeek = w.index === raceWeek;
    const raceDay = weekday(race.date);
    const quiet = w.isRecovery || w.phase === 'taper' || n < 2 || none || runsPerWeek < 4;
    const keys = w.isRecovery && w.targetRuns < 3 ? 0 : isRaceWeek ? (raceDay >= 3 && runsPerWeek >= 4 ? 1 : 0) : quiet ? 1 : 2;
    /** Runs left over for a second easy run. */
    const roomy = runsPerWeek >= 4 && keys === 1 && !w.isRecovery && w.phase !== 'taper';

    if (isRaceWeek && raceDay < 2) {
      out.set(w.index, []);
      return;
    }

    if (t.long > 0) {
      const wantsPace = t.long >= 50 && open.has('longpace') && distance !== '5k' && !w.isRecovery && ((w.phase === 'build' && paceNext) || (w.phase === 'peak' && (distance !== '10k' || paceNext)));
      if (w.phase === 'build' || w.phase === 'peak') if (!w.isRecovery) paceNext = !paceNext;
      const near = (v: WorkoutVariant) => v.approxMinutes <= t.long * 1.02 && v.approxMinutes >= t.long * 0.88;
      const reason = longReason(w, distance, wantsPace, n === 0 ? 0 : Math.round(t.long - before));
      if (wantsPace) {
        const v = choose(PACE_LONG[distance], w.index, progress, (x) => near(x) && !!x.phase?.includes(w.phase) && hardMinutes(x.steps) <= t.total * 0.25 && (x.load < 5 || raceWeek - w.index >= 3));
        const idea = v ? library(v, 'long', reason, w.index, 'pace') : own('longpace', 'long', t.long, reason);
        hardLeft -= hardMinutes(v ? v.steps : buildSteps('longpace', idea.range));
        ideas.push(idea);
      } else {
        const v = none ? undefined : choose(STEADY_LONG, w.index, 1, (x) => near(x) && !!x.phase?.includes(w.phase) && (!x.raceFocus || x.raceFocus.includes(distance)));
        if (v) hardLeft -= hardMinutes(v.steps);
        ideas.push(v ? library(v, 'long', reason, w.index, 'long') : own('long', 'long', t.long, none ? 'Same easy effort, a little longer. Walk whenever you like.' : reason));
      }
    }

    // A taper keeps the usual number of runs and makes them shorter (code E1).
    const runs = Math.max(2, (w.phase === 'taper' ? runsPerWeek : w.targetRuns) - (isRaceWeek ? 1 : 0));
    const keyIdeas: Idea[] = [];
    const weekKm = t.total / perKm;
    const longest = w.phase === 'taper' ? Math.max(38, t.total * 0.4) : w.isRecovery ? Math.max(t.long / 1.8, 40) : Math.max(t.long / 1.1, 55);
    const fits = (share: number) => (v: WorkoutVariant) => {
      const hard = hardMinutes(v.steps);
      const fast = v.type === 'vo2max' || v.type === 'intervals';
      return hard <= hardLeft * share && v.approxMinutes <= Math.min(longest, keyRoom) && (!fast || hard / 5 <= Math.min(10, Math.max(3, weekKm * 0.08)));
    };
    // A key session never squeezes the other runs of the week down to nothing.
    const keyRoom = none ? Infinity : t.total - t.long - Math.max(0, runs - 2) * MIN_EASY_KM * perKm;
    const [a, b] = KEYS[w.phase][distance];
    const raceFirst = w.phase === 'peak' || w.phase === 'taper' || keys === 2;
    const strands = raceFirst || turn % 2 === 0 ? [a, b] : [b, a];
    if (!w.isRecovery) turn++;
    const at = w.phase === 'taper' ? (isRaceWeek && phase.length > 1 ? 0 : 1) : progress;
    const fresh = (v?: WorkoutVariant) => !!v && lastUsed.get(v.id) !== w.index - 1;
    const addKey = (v: WorkoutVariant) => {
      hardLeft -= hardMinutes(v.steps);
      keyIdeas.push(library(v, 'key', keyReason(v.type, w.phase, distance), w.index, KEYS[w.phase][distance][0].includes(v.id) ? `${w.phase}-a` : `${w.phase}-b`));
    };
    const pair = keys === 2 ? strands.map((ladder) => choose(ladder, w.index, at, fits(0.5))) : [];
    if (pair.length === 2 && pair[0] && pair[1]) pair.forEach((v) => addKey(v!));
    else if (keys > 0) {
      const options = [...strands, FIRST_FASTER].map((ladder) => choose(ladder, w.index, at, fits(1)));
      const v = options.find(fresh) ?? (w.isRecovery ? undefined : options.find(Boolean));
      if (v) addKey(v);
    }

    // Easy runs share what the long run and the key sessions leave, so the week lands near its aim.
    const left = t.total - t.long - keyIdeas.reduce((sum, i) => sum + (i.variant?.approxMinutes ?? 0), 0);
    const each = left / Math.max(1, runs - (t.long > 0 ? 1 : 0) - keyIdeas.length);
    const easyMax = none ? START_MINUTES : Math.max(MIN_EASY_KM * perKm, Math.min(each * 1.06, t.long > 0 ? t.long / (w.isRecovery ? 1.15 : 1.4) : Infinity));
    const nearEasy = (v: WorkoutVariant) => v.approxMinutes <= easyMax * 1.08 && v.approxMinutes >= easyMax * 0.88;

    if (none && !canJog10) {
      const safe = Math.max(START_MINUTES, Math.floor(before / 5) * 5.5);
      const steps = RUN_WALK.map(allowed).filter((x): x is WorkoutVariant => !!x && x.approxMinutes <= safe);
      const v = (isRaceWeek && lastOfStrand.get('runwalk')) || steps[Math.min(steps.length - 1, Math.floor((n / weeks.length) * RUN_WALK.length))];
      if (v) {
        const again = lastUsed.has(v.id);
        ideas.push(library(v, 'easy', isRaceWeek ? 'Familiar and short. Save your legs for the day.' : again ? 'The same again. Repeating it is how it starts to feel easy.' : 'Running a little more and walking a little less, step by step.', w.index, 'runwalk'));
      }
    } else {
      const quick = open.has('strides') && !w.isRecovery && easyMax >= 24 && (isRaceWeek || (w.phase !== 'taper' && (n % 2 === 0 || roomy)));
      if (quick) {
        const v = variantById('pickups-6x30s')!;
        const reason = isRaceWeek ? 'A few quick steps to shake off the taper. Leave at least a day before the race.' : 'Easy, with a few quick bits so your legs remember how to move fast.';
        ideas.push(isRaceWeek || nearEasy(v) ? library(v, 'easy', reason, w.index, 'strides') : own('strides', 'easy', easyMax, reason));
      }
      if (!quick || roomy) {
        const v = none ? undefined : choose(EASY, w.index, 1, nearEasy);
        const reason = w.phase === 'taper' ? 'Short and relaxed. The work is already done.' : w.isRecovery ? 'Relaxed running keeps the rhythm while you recover.' : 'Most of your week should feel like this. It’s where fitness grows.';
        ideas.push(v ? library(v, 'easy', reason, w.index, 'easy') : own('easy', 'easy', easyMax, reason));
      }
    }
    if (isRaceWeek && ideas.every((i) => i.type !== 'easy')) ideas.push(own('easy', 'easy', Math.min(easyMax, 25), 'Very easy, a day or two before. Or simply rest.', 'Short easy run'));
    ideas.reverse().sort((a, b) => (a.role === 'long' ? 1 : 0) - (b.role === 'long' ? 1 : 0));

    ideas.push(...keyIdeas);
    out.set(w.index, ideas.slice(0, 4));
  });
  return out;
}

/** Ideas for the runner's own block. */
export function ideasFor(block: Block, input: CheckInput, sizing: Sizing, stage: number, today: string, canJog10: boolean): Map<number, Idea[]> {
  return suggestBlock({
    weeks: block.weeks,
    race: block.race,
    sizing,
    runsPerWeek: runsAWeek(input.goal),
    stage,
    from: block.current,
    longestMin: longestBefore(input.plan, input.runs ?? [], today, block.current, input.runner),
    aims: weekAims(input),
    canJog10,
  });
}

export const runsAWeek = (goal: Goal) => goal.habit.runsPerWeek || goal.habit.days.length || 3;

export function isAdded(plan: Plan, weekIndex: number, idea: Idea): boolean {
  return plan.workouts.some((w) => w.weekIndex === weekIndex && (idea.variant ? w.variantId === idea.id : w.type === idea.type && !w.variantId));
}

// Placing a session ------------------------------------------------------------------

export interface DayOption {
  date: string;
  state: 'past' | 'taken' | 'race' | 'open';
  verdict: Verdict;
  reason: string;
  ruleId?: string;
  range: Range;
  variant?: VariantPick;
}

export interface Placement {
  days: DayOption[];
  /** The day that fits best, if any does. */
  best?: DayOption;
  /** The session was too long for the runner or the week, so it became a run that fits. */
  trimmed?: 'runner' | 'week';
}

/** Rules about how far: a run or its week is longer than suits the runner. */
const TOO_FAR = new Set(['B1', 'B2', 'B3', 'B5', 'B7', 'E1']);

/** Tries a session on every day of a week and has the guardrails judge each. */
export function placeIdea(input: CheckInput, weekIndex: number, idea: Idea, today: string): Placement {
  const { plan, goal } = input;
  const week = plan.weeks[weekIndex];
  const mine = plan.workouts.filter((w) => w.weekIndex === weekIndex);
  const raceDate = goal.race && goal.race.date >= week.startDate ? goal.race.date : undefined;
  const attempt = (variant: VariantPick | undefined, base: Range): DayOption[] =>
    DAY_SHORT.map((_, d) => {
      const date = addDays(week.startDate, d);
      const range = variant ? base : safeRange(input, weekIndex, date, base);
      const state = date < today ? 'past' : raceDate && date >= raceDate ? 'race' : mine.some((w) => w.date === date) ? 'taken' : 'open';
      if (state !== 'open') return { date, state, verdict: 'blocked', reason: '', range, variant };
      return { date, state, range, variant, ...judgeChange(input, addWorkout(plan, weekIndex, date, idea.type, range, goal, variant), weekIndex) };
    });

  let days = attempt(idea.variant && pickOf(idea.variant), idea.range);
  let open = days.filter((d) => d.state === 'open');
  const canTrim = !!idea.variant && open.length > 0 && (idea.role === 'long' || idea.type === 'easy');
  const trimmed = !canTrim ? undefined : open.every((d) => d.ruleId === 'B1') ? 'runner' : open.every((d) => TOO_FAR.has(d.ruleId ?? '')) ? 'week' : undefined;
  if (trimmed) {
    days = attempt(undefined, sized(idea.variant!.approxMinutes, sizesFor(input.runner, goal).long.unit, minPerKm(input.runner)));
    open = days.filter((d) => d.state === 'open');
  }

  const usual = goal.habit.days;
  const near = (date: string, test: (w: PlannedWorkout) => boolean) => plan.workouts.some((w) => Math.abs(daysBetween(w.date, date)) === 1 && test(w));
  const score = (d: DayOption) => {
    const wd = weekday(d.date);
    let s = { good: 0, ok: 0, warn: 4, blocked: 100 }[d.verdict];
    if (usual.length && !usual.includes(wd)) s += 3;
    if (idea.role === 'long') s += wd === 6 ? 0 : wd === 5 ? 0.5 : 2;
    if (idea.role === 'key') s += wd >= 5 ? 1.5 : 0;
    if (idea.role !== 'easy' && near(d.date, (w) => isHard(w) || isLong(w))) s += 2;
    return s;
  };
  const best = open.filter((d) => d.verdict !== 'blocked').sort((a, b) => score(a) - score(b))[0];
  return { days, best, trimmed };
}

// Setting a challenge ------------------------------------------------------------------

/** Calendar weeks from this one up to the week of the race. */
export const weeksUntil = (today: string, date: string) => Math.ceil((daysBetween(mondayOf(today), date) + 1) / 7);

/** Someone new to running needs time to reach 30 minutes first (Couch to 5K takes 9 weeks). A coaching estimate. */
const FROM_SCRATCH_WEEKS: Record<RaceDistance, number> = { '5k': 9, '10k': 14, half: 20, marathon: 30 };
/** A long run that makes the distance comfortable, in minutes. */
const READY_LONG: Record<RaceDistance, number> = { '5k': 30, '10k': 55, half: 95, marathon: 150 };

export const weeksNeeded = (distance: RaceDistance, experience: Runner['experience']) => (experience === 'none' ? FROM_SCRATCH_WEEKS[distance] : MIN_BLOCK_WEEKS[distance]);

/** The first Sunday that leaves enough weeks. */
export const saferDate = (today: string, distance: RaceDistance, experience: Runner['experience']) => addDays(mondayOf(today), weeksNeeded(distance, experience) * 7 - 1);

export interface TimeCheck {
  level: 'good' | 'tight' | 'short';
  weeks: number;
  need: number;
  title: string;
  text: string;
  options: { label: string; distance?: RaceDistance; date?: string }[];
}

/** An honest look at the time available. Advice only: the runner decides. */
export function checkTime(race: Pick<Race, 'distance' | 'date'>, weeks: Week[], from: number, sizing: Sizing, runsPerWeek: number, longestMin: number, aims: Map<number, number>, today: string): TimeCheck {
  const { distance, date } = race;
  const name = distanceName(distance);
  const a = `${distance === '5k' || distance === '10k' ? distance.toUpperCase() : name}`;
  const have = weeksUntil(today, date);
  const need = weeksNeeded(distance, sizing.experience);
  const longest = Math.max(0, ...[...typicalWeeks(weeks, from, distance, sizing, runsPerWeek, longestMin, aims).values()].map((t) => t.long));
  const reach = Math.round(longest / 5) * 5;
  const options: TimeCheck['options'] = [];
  const shorter = [...DISTANCES].reverse().find((d) => weeksNeeded(d.id, sizing.experience) <= have && RACE_KM[d.id] < RACE_KM[distance]);
  if (have < need) options.push({ label: `Move to ${dayAndDate(saferDate(today, distance, sizing.experience), today)}`, date: saferDate(today, distance, sizing.experience) });
  if (shorter && (have < need || longest < READY_LONG[distance])) options.push({ label: `Try a ${shorter.long} instead`, distance: shorter.id });

  const weeksText = `${have} week${have === 1 ? '' : 's'}`;
  if (have < need) {
    const why = sizing.experience === 'none' ? `Going from new to a ${a} usually takes about ${need} weeks` : `Most runners want at least ${need} weeks for a ${a}`;
    return {
      level: 'short', weeks: have, need, options,
      title: `${weeksText} is short for a ${a}`,
      text: `${why}, so there’s time to grow and then rest. You can still go for it: run it for fun, not for time, and keep your runs easy.`,
    };
  }
  if (longest < READY_LONG[distance]) {
    return {
      level: 'tight', weeks: have, need, options,
      title: 'Doable, with some patience',
      text: `Growing safely from where you are, your longest run would reach about ${reach} minutes. For a ${a}, around ${READY_LONG[distance]} feels comfortable. More weeks would help, or plan some walking.`,
    };
  }
  return {
    level: 'good', weeks: have, need, options: [],
    title: have > 20 ? 'Loads of time' : 'Plenty of time',
    text: have > 20 ? `${weeksText}. The extra ones go to easy base running, which is the best use for them.` : `${weeksText} is enough to build up and still rest before the day.`,
  };
}

/** A target time as seconds, reading "1:45" for a half as hours and minutes. Null when it can't be that distance. */
export function parseTarget(text: string, distance: RaceDistance): number | null {
  const raw = parseDuration(text);
  if (!raw) return null;
  const km = RACE_KM[distance];
  const ok = (sec: number) => sec / km >= 150 && sec / km <= 900;
  if (ok(raw)) return raw;
  return text.split(':').length === 2 && ok(raw * 60) ? raw * 60 : null;
}

/** Runs the runner planned that a new frame has no room for. */
export function lostRuns(before: Plan, after: Plan): PlannedWorkout[] {
  const kept = new Set(after.workouts.map((w) => w.id));
  return before.workouts.filter((w) => w.type !== 'timetrial' && !w.finishedRunId && !kept.has(w.id));
}
