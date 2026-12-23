/**
 * Plan engine. RunnX does not write training plans: the runner builds their
 * own weeks and the guardrails (guardrails.ts) check and teach.
 *
 * This module only gives the plan its frame (block length, phases, weeks)
 * and the editing operations runners use to fill it in.
 */
import { CATALOG, buildSteps, rangeFor, runSizes, type RunSizes } from './catalog';
import { addDays, daysBetween, mondayOf } from './dates';
import type { Paced } from './mileage';
import { variantMinutes } from './workoutLibrary';
import type { Goal, Phase, PhaseName, Plan, PlannedWorkout, Range, Runner, WorkoutStep, WorkoutType } from './types';

/** What run sizes are based on: the runner's level and current running. */
export type Sizing = Paced & Pick<Runner, 'experience'> & Partial<Pick<Runner, 'weeklyKm' | 'runsPerWeekNow' | 'longestRecentKm'>>;

export interface BlockInput {
  runner: Sizing;
  goal: Goal;
  /** Monday the block starts on. */
  startDate: string;
}

const RACE_KM: Record<string, number> = { '5k': 5, '10k': 10, half: 21.1, marathon: 42.2 };

export const DEFAULT_WEEKLY_KM: Record<Runner['experience'], number> = { none: 6, some: 15, lots: 40 };

/** Easy and long run sizes for a runner. Absolute beginners run by time. */
export function sizesFor(s: Sizing, goal?: Goal): RunSizes {
  if (s.experience === 'none') {
    return { easy: { min: 20, max: 30, unit: 'min' }, long: { min: 30, max: 40, unit: 'min' }, weeklyKm: 0, longShare: 0 };
  }
  const runs = s.runsPerWeekNow || goal?.habit.runsPerWeek || goal?.habit.days.length || 3;
  return runSizes(s.weeklyKm ?? DEFAULT_WEEKLY_KM[s.experience], runs, s.longestRecentKm);
}

/** A sensible starting size for an easy run, before the runner adjusts it. */
export function baseRange(s: Sizing, goal?: Goal): Range {
  return sizesFor(s, goal).easy;
}

export function defaultRange(type: WorkoutType, s: Sizing, goal?: Goal): Range {
  if (type === 'timetrial' && goal?.race) {
    const km = RACE_KM[goal.race.distance];
    return { min: km, max: km, unit: 'km' };
  }
  const range = rangeFor(type, sizesFor(s, goal));
  // Sessions built from set steps take as long as their steps, however far the runner's easy runs are.
  return CATALOG[type].hard ? rangeOfSteps(buildSteps(type, range)) : range;
}

/** Without a race the plan simply rolls on, this many weeks at a time. */
const ROLLING_WEEKS = 8;
/** Build, peak and taper are sized for at most this many weeks; extra time goes to base. */
const MAX_BLOCK_WEEKS = 16;

function blockLength(goal: Goal, startDate: string): number {
  if (!goal.race) return ROLLING_WEEKS;
  return Math.max(1, Math.ceil((daysBetween(startDate, goal.race.date) + 1) / 7));
}

/** Splits a block into base / build / peak / taper, sized to the weeks committed. */
export function makePhases(total: number, hasRace: boolean): Phase[] {
  // Phases only mean something when they lead to a race or time goal.
  if (!hasRace) return [{ name: 'base', startWeek: 0, endWeek: total - 1 }];
  const sized = Math.min(total, MAX_BLOCK_WEEKS);
  const taper = sized >= 10 ? 2 : 1;
  const peak = sized >= 3 ? Math.max(1, Math.round(sized * 0.2)) : 0;
  const build = sized >= 4 ? Math.max(1, Math.round(sized * 0.35)) : 0;
  const base = total - taper - peak - build;
  const phases: Phase[] = [];
  let w = 0;
  for (const [name, len] of [['base', base], ['build', build], ['peak', peak], ['taper', taper]] as [PhaseName, number][]) {
    if (len <= 0) continue;
    phases.push({ name, startWeek: w, endWeek: w + len - 1 });
    w += len;
  }
  return phases;
}

/** The empty frame of a block: weeks and phases, no workouts. */
export function createBlock({ runner, goal, startDate }: BlockInput): Plan {
  const total = blockLength(goal, startDate);
  const phases = makePhases(total, !!goal.race);
  const base = baseRange(runner, goal);
  const days = goal.habit.runsPerWeek || goal.habit.days.length || 3;
  const weeks = Array.from({ length: total }, (_, w) => {
    const phase = phases.find((p) => w >= p.startWeek && w <= p.endWeek)?.name ?? 'base';
    const isRecovery = phase !== 'taper' && w > 0 && (w + 1) % 4 === 0;
    // The streak target comes from the runner's habit goal; lighter weeks ask one run fewer.
    const targetRuns = isRecovery || phase === 'taper' ? Math.max(1, days - 1) : days;
    return {
      index: w,
      startDate: addDays(startDate, w * 7),
      phase,
      targetRuns,
      targetRange: { min: base.min * days, max: base.max * days, unit: base.unit },
      isRecovery,
    };
  });
  let plan: Plan = { id: `plan-${startDate}`, source: 'built', startDate, phases, weeks, workouts: [], blockStart: goal.race ? 0 : undefined };
  // The race or time trial itself is the one session RunnX places: it's the goal.
  if (goal.race) {
    const idx = Math.min(total - 1, Math.floor(daysBetween(startDate, goal.race.date) / 7));
    plan = addWorkout(plan, idx, goal.race.date, 'timetrial', defaultRange('timetrial', runner, goal), goal);
  }
  return plan;
}

/** Swaps in a new frame from the current week on. Weeks already behind the runner, and every run they planned, stay. */
export function reframe(plan: Plan, runner: Sizing, goal: Goal, today: string): Plan {
  const from = plan.weeks.filter((w) => addDays(w.startDate, 6) < today).length;
  const kept = plan.weeks.slice(0, from);
  const next = createBlock({ runner, goal, startDate: addDays(plan.startDate, from * 7) });
  const weeks = [...kept, ...next.weeks.map((w) => ({ ...w, index: w.index + from }))];
  // The week in progress keeps its own target, so a new goal never moves the streak's goalposts.
  const current = plan.weeks[from];
  if (current) weeks[from] = { ...weeks[from], targetRuns: Math.min(weeks[from].targetRuns, current.targetRuns) };
  const before: Phase[] = plan.phases.filter((p) => p.startWeek < from).map((p) => ({ ...p, endWeek: Math.min(p.endWeek, from - 1) }));
  const mine = plan.workouts.filter((w) => w.weekIndex < weeks.length && (w.type !== 'timetrial' || w.finishedRunId || w.weekIndex < from));
  return {
    ...plan,
    weeks,
    phases: [...before, ...next.phases.map((p) => ({ ...p, startWeek: p.startWeek + from, endWeek: p.endWeek + from }))],
    workouts: sorted([...mine, ...next.workouts.map((w) => ({ ...w, weekIndex: w.weekIndex + from }))]),
    blockStart: goal.race ? from : undefined,
  };
}

/** Keeps at least a month of weeks ahead of the runner, so a plan never runs out. */
export function extendPlan(plan: Plan, runner: Sizing, goal: Goal, today: string): Plan {
  const racing = goal.race && goal.race.date >= today;
  const ahead = plan.weeks.filter((w) => w.startDate > today).length;
  if (racing || ahead >= 4 || plan.weeks.length === 0) return plan;
  const from = plan.weeks.length;
  const more = createBlock({ runner, goal: { ...goal, race: undefined }, startDate: addDays(plan.startDate, from * 7) });
  const weeks = [...plan.weeks, ...more.weeks.map((w) => ({ ...w, index: w.index + from }))];
  return extendPlan({ ...plan, weeks, phases: [...plan.phases, { name: 'base', startWeek: from, endWeek: weeks.length - 1 }] }, runner, goal, today);
}

function titleFor(type: WorkoutType, goal?: Goal): string {
  if (type === 'timetrial' && goal?.race) {
    const d = { '5k': '5K', '10k': '10K', half: 'Half marathon', marathon: 'Marathon' }[goal.race.distance];
    return goal.race.kind === 'race' ? `Race day: ${d}` : `${d} time trial`;
  }
  return CATALOG[type].label;
}

const sorted = (ws: PlannedWorkout[]) => [...ws].sort((a, b) => a.date.localeCompare(b.date));
const queued = (w: PlannedWorkout) => (w.syncStatus === 'sent' ? ('queued' as const) : w.syncStatus);
let seq = 0;

/** A specific session from the workout library (or a custom one) to use instead of the type's default. */
export interface VariantPick {
  id: string;
  name: string;
  summary?: string;
  steps: WorkoutStep[];
  xpMultiplier: number;
  range?: Range;
}

export function rangeOfSteps(steps: WorkoutStep[]): Range {
  const minutes = Math.round(variantMinutes(steps));
  return { min: minutes, max: minutes, unit: 'min' };
}

export function addWorkout(plan: Plan, weekIndex: number, date: string, type: WorkoutType, range: Range, goal?: Goal, variant?: VariantPick): Plan {
  const w: PlannedWorkout = {
    id: `w${weekIndex}-${date}-${type}-${Date.now().toString(36)}${(seq++).toString(36)}`,
    weekIndex,
    date,
    type,
    title: variant && type !== 'timetrial' ? variant.name : titleFor(type, goal),
    purpose: variant?.summary ?? CATALOG[type].purpose,
    range: variant && type !== 'timetrial' ? variant.range ?? rangeOfSteps(variant.steps) : range,
    steps: variant?.steps ?? buildSteps(type, range),
    syncStatus: 'local',
    variantId: variant?.id,
    xpMultiplier: variant?.xpMultiplier,
  };
  return { ...plan, workouts: sorted([...plan.workouts, w]) };
}

export function removeWorkout(plan: Plan, id: string): Plan {
  return { ...plan, workouts: plan.workouts.filter((w) => w.id !== id) };
}

export function swapWorkout(plan: Plan, id: string, type: WorkoutType, sizing: Sizing = { experience: 'some' }): Plan {
  return {
    ...plan,
    workouts: plan.workouts.map((w) => {
      if (w.id !== id) return w;
      const range = defaultRange(type, sizing);
      return { ...w, type, title: CATALOG[type].label, purpose: CATALOG[type].purpose, range, steps: buildSteps(type, range), swappedFrom: w.type, syncStatus: queued(w), variantId: undefined, xpMultiplier: undefined };
    }),
  };
}

export function moveWorkout(plan: Plan, id: string, date: string): Plan {
  return { ...plan, workouts: sorted(plan.workouts.map((w) => (w.id === id ? { ...w, movedFrom: w.movedFrom ?? w.date, date, weekIndex: weekIndexOf(plan, date), syncStatus: queued(w) } : w))) };
}

/** Copies one week's runs onto another week, same weekdays. Replaces what was there. */
export function copyWeek(plan: Plan, from: number, to: number, goal?: Goal): Plan {
  const src = plan.weeks[from];
  const dst = plan.weeks[to];
  if (!src || !dst) return plan;
  let next: Plan = { ...plan, workouts: plan.workouts.filter((w) => w.weekIndex !== to || w.type === 'timetrial') };
  for (const w of plan.workouts.filter((x) => x.weekIndex === from && x.type !== 'timetrial')) {
    const date = addDays(dst.startDate, daysBetween(src.startDate, w.date));
    next = addWorkout(next, to, date, w.type, w.range, goal, w.variantId ? { id: w.variantId, name: w.title, summary: w.purpose, steps: w.steps, xpMultiplier: w.xpMultiplier ?? 1, range: w.range } : undefined);
  }
  return next;
}

export function weekIndexOf(plan: Plan, date: string): number {
  return Math.floor(daysBetween(plan.startDate, mondayOf(date)) / 7);
}

/** Changes a run's size (used by the B1 "shorten" fix). */
export function resizeWorkout(plan: Plan, id: string, range: Range): Plan {
  // Resizing replaces a fixed session with the standard one, so the steps match the new size.
  const standard = (w: PlannedWorkout) => (w.variantId ? { title: CATALOG[w.type].label, purpose: CATALOG[w.type].purpose, variantId: undefined, xpMultiplier: undefined } : {});
  return { ...plan, workouts: plan.workouts.map((w) => (w.id === id ? { ...w, ...standard(w), range, steps: buildSteps(w.type, range), syncStatus: queued(w) } : w)) };
}
