/**
 * Tweaking a session: a list of steps becomes something a runner can edit
 * (warm-up, blocks of repeats, cool-down, or just a range), and goes back to
 * steps with a fitting name and a fair XP value.
 * Pure data and functions: no React Native imports.
 */
import { CATALOG, buildSteps, formatRange } from './catalog';
import { addDays, daysBetween, weekday } from './dates';
import { capRange, judgeChange, longestBefore, roomLeft, safeRange, sizingFor, type CheckInput, type Verdict } from './guardrails';
import { minPerKm } from './mileage';
import { addWorkout, defaultRange, rangeOfSteps, removeWorkout, type Sizing, type VariantPick } from './planEngine';
import type { Goal, Plan, PlannedWorkout, Range, WorkoutStep, WorkoutType } from './types';
import { XP_MULTIPLIER, estimateLoad, variantById, variantMinutes, type WorkoutVariant } from './workoutLibrary';

export type StepUnit = WorkoutStep['unit'];
export type Effort = WorkoutStep['intensity'];

/** A session on its way to a day: from the library, the runner's own, or the standard one (no variantId). */
export interface Session {
  type: WorkoutType;
  name: string;
  summary: string;
  steps: WorkoutStep[];
  range: Range;
  xpMultiplier?: number;
  variantId?: string;
}

/** A saved pick that remembers its range, for easy and long runs. */
export type SessionPick = VariantPick & { range?: Range };

export interface Block {
  reps: number;
  work: WorkoutStep;
  recover?: WorkoutStep;
  /** The work step before any edits, so its own wording returns when the effort does. */
  was: WorkoutStep;
}

export interface Draft {
  warm?: WorkoutStep;
  cool?: WorkoutStep;
  blocks: Block[];
  /** Easy and long runs are a range to land in instead of blocks. */
  range?: Range;
}

export interface Judged {
  verdict: Verdict;
  reason: string;
  ruleId?: string;
}

export const EFFORT_LABEL: Record<Effort, string> = { 1: 'Very easy', 2: 'Easy', 3: 'Steady', 4: 'Hard', 5: 'Very hard' };

export const isQuality = (type: WorkoutType) => CATALOG[type].hard;
/** Strides stay short and long runs stay steady, so a hard session can't hide inside an easy one. */
export const maxEffort = (type: WorkoutType): Effort => (type === 'long' ? 3 : 5);
const MAX_STRIDE_MIN = 1;
export const MAX_REPS = 24;

const bare = ({ repeat: _, ...s }: WorkoutStep): WorkoutStep => s;
const repeated = (s: WorkoutStep, reps: number): WorkoutStep => (reps > 1 ? { ...bare(s), repeat: reps } : bare(s));
const minutes = (s: WorkoutStep) => variantMinutes([{ ...bare(s), repeat: 60 }]) / 60;
export const amount = (s: Pick<WorkoutStep, 'value' | 'unit'>) => `${s.value} ${s.unit}`;
export const isRangeRun = (type: WorkoutType, steps: WorkoutStep[]) => (type === 'easy' || type === 'long') && steps.length === 1;

// Steps to draft and back ------------------------------------------------------

export function draftOf(s: Pick<Session, 'type' | 'steps' | 'range'>): Draft {
  if (isRangeRun(s.type, s.steps)) return { blocks: [], range: s.range };
  const steps = [...s.steps];
  const walks = s.type === 'runwalk';
  const edge = (x: WorkoutStep | undefined, kind: WorkoutStep['kind']) => !!x && !x.repeat && (x.kind === kind || (walks && x.kind === 'walk'));
  const warm = edge(steps[0], 'warmup') ? steps.shift() : undefined;
  const cool = edge(steps.at(-1), 'cooldown') ? steps.pop() : undefined;
  const blocks: Block[] = [];
  for (let i = 0; i < steps.length; i++) {
    const work = steps[i];
    const next = steps[i + 1];
    const reps = work.repeat ?? 1;
    const paired = !!next && work.kind === 'run' && (next.repeat ?? 1) === reps && (next.kind !== 'run' || reps > 1);
    blocks.push({ reps, work: bare(work), was: bare(work), ...(paired && { recover: bare(next) }) });
    if (paired) i++;
  }
  return { warm, cool, blocks };
}

const middle = (r: Range) => Math.round(((r.min + r.max) / 2) * 10) / 10;

function stepsOf(base: Pick<Session, 'steps'>, d: Draft): WorkoutStep[] {
  if (d.range) return [{ ...base.steps[0], value: middle(d.range), unit: d.range.unit }];
  const out: WorkoutStep[] = [];
  if (d.warm && d.warm.value > 0) out.push(d.warm);
  for (const b of d.blocks) {
    out.push(repeated(b.work, b.reps));
    if (b.recover && b.recover.value > 0) out.push(repeated(b.recover, b.reps));
  }
  if (d.cool && d.cool.value > 0) out.push(d.cool);
  return out;
}

// Editing ----------------------------------------------------------------------

const STEP: Record<StepUnit, (v: number) => number> = {
  s: (v) => (v < 30 ? 5 : 15),
  m: (v) => (v < 400 ? 50 : 100),
  km: (v) => (v < 3 ? 0.5 : 1),
  min: () => 1,
};
const MOST: Record<StepUnit, number> = { s: 600, m: 5000, km: 42, min: 180 };

/** The next round amount up or down: 1.6 km goes to 2 or 1.5. */
export function nudge(value: number, unit: StepUnit, up: boolean, min: number): number {
  const step = STEP[unit](up ? value : value - 0.001);
  const n = up ? Math.floor(value / step + 1.0001) * step : Math.ceil(value / step - 1.0001) * step;
  return Math.max(min, Math.min(MOST[unit], Math.round(n * 10) / 10));
}

/** Changes a step's length and keeps any amount in its label true. */
export function resizeStep(s: WorkoutStep, value: number, unit: StepUnit): WorkoutStep {
  const next = { ...s, value, unit };
  const label = s.label.replace(/^Mile\b/, amount(s)).replace(amount(s), amount(next));
  return { ...next, label };
}

const OTHER_UNIT: Record<StepUnit, StepUnit> = { min: 'km', km: 'min', s: 'm', m: 's' };
const ROUND_TO: Record<StepUnit, number> = { min: 1, km: 0.5, s: 15, m: 100 };

/** Switches between time and distance, keeping the step about as long. */
export function switchUnit(s: WorkoutStep): WorkoutStep {
  const unit = OTHER_UNIT[s.unit];
  const each = minutes({ ...s, value: 1, unit });
  const value = Math.max(ROUND_TO[unit], Math.round(minutes(s) / each / ROUND_TO[unit]) * ROUND_TO[unit]);
  return resizeStep(s, value, unit);
}

export function switchRangeUnit(r: Range): Range {
  const to = (n: number) => (r.unit === 'km' ? Math.round((n * 6) / 5) * 5 : Math.round((n / 6) * 2) / 2);
  return { min: to(r.min), max: to(r.max), unit: r.unit === 'km' ? 'min' : 'km' };
}

export function withEffort(b: Block, intensity: Effort): Block {
  const label = intensity === b.was.intensity ? resizeStep(b.was, b.work.value, b.work.unit).label : EFFORT_LABEL[intensity];
  return { ...b, work: { ...b.work, intensity, label } };
}

export const tooLongForType = (type: WorkoutType, s: WorkoutStep) => type === 'strides' && s.intensity >= 3 && minutes(s) > MAX_STRIDE_MIN;

export const newBlock = (): Block => {
  const work: WorkoutStep = { kind: 'run', label: 'Steady', value: 10, unit: 'min', intensity: 3 };
  return { reps: 1, work, was: work };
};
export const newRecovery = (): WorkoutStep => ({ kind: 'recover', label: 'Easy jog', value: 2, unit: 'min', intensity: 1 });

/** Trims a session until it fits within a number of minutes: repeats first, then the length of the blocks. */
export function fitTo(s: Pick<Session, 'type' | 'steps'>, draft: Draft, max: number, perKm: number): Draft {
  if (draft.range) return { ...draft, range: capRange(draft.range, max, perKm) };
  let d = draft;
  const total = () => variantMinutes(stepsOf(s, d));
  const change = (i: number, b: Block) => { d = { ...d, blocks: d.blocks.map((x, k) => (k === i ? b : x)) }; };
  for (let guard = 0; guard < 200 && total() > max; guard++) {
    const bySize = d.blocks.map((b, i) => ({ b, i, size: minutes(b.work) * b.reps })).sort((x, y) => y.size - x.size);
    const many = bySize.find(({ b }) => b.reps > 2);
    const long = bySize.find(({ b }) => nudge(b.work.value, b.work.unit, false, ROUND_TO[b.work.unit]) < b.work.value && minutes(b.work) > 3);
    if (many) change(many.i, { ...many.b, reps: many.b.reps - 1 });
    else if (long) change(long.i, { ...long.b, work: resizeStep(long.b.work, nudge(long.b.work.value, long.b.work.unit, false, ROUND_TO[long.b.work.unit]), long.b.work.unit) });
    else break;
  }
  return d;
}

// Naming and XP ----------------------------------------------------------------

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isMain = (b: Block) => b.work.kind === 'run' && b.work.intensity >= 3;
const sizeOf = (b: Block) => (b.reps > 1 ? `${b.reps} × ${amount(b.work)}` : amount(b.work));

function nameFor(base: Session, d: Draft): string {
  if (d.range) return same(d.range, base.range) ? base.name : base.name.replace(/ [\d.–]+ (min|h|km)$/, ` ${formatRange(d.range)}`);
  const old = draftOf(base);
  if (old.blocks.length === d.blocks.length && old.blocks.every((b, i) => sizeOf(b) === sizeOf(d.blocks[i]) && same(b.recover?.value, d.blocks[i].recover?.value))) return base.name;
  if (base.type === 'timetrial' && d.blocks.length === 1) return `${amount(d.blocks[0].work)} time trial`;
  if (base.type === 'runwalk') {
    const [b] = d.blocks;
    return b?.recover && d.blocks.length === 1 ? `Run ${amount(b.work)} / walk ${amount(b.recover)} × ${b.reps}` : CATALOG.runwalk.label;
  }
  if (!/\d/.test(base.name)) return base.name;
  const main = d.blocks.filter(isMain);
  const oldMain = old.blocks.filter(isMain);
  if (main.length === 1 && base.type === 'longpace') return `Long run with ${sizeOf(main[0])} at race pace`;
  if (main.length === 1 && oldMain.length === 1 && base.name.includes(sizeOf(oldMain[0]))) {
    const renamed = base.name.replace(sizeOf(oldMain[0]), sizeOf(main[0]));
    const [was, now] = [oldMain[0].recover, main[0].recover];
    return was && now ? renamed.replace(`/ ${amount(was)} off`, `/ ${amount(now)} off`) : renamed;
  }
  return `${CATALOG[base.type].label}, your way`;
}

function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const TWEAK = /^tweak-(.+)-[^-]+$/;
const STANDARD = 'standard';
/** The library or own workout a session started from. */
export const rootId = (id?: string) => id?.match(TWEAK)?.[1] ?? id;
export const isTweaked = (id?: string) => !!id && TWEAK.test(id);

/** What a session is worth is read from its short end, because that is when it counts as done. */
const worthSteps = (s: Pick<Session, 'steps' | 'range'>, ranged: boolean) => (ranged ? [{ ...s.steps[0], value: s.range.min, unit: s.range.unit }] : s.steps);

/** A harder version is worth at least as much as the original, an easier one never more. */
function worthOf(base: Session, steps: WorkoutStep[], range: Range, ranged: boolean): number {
  const was = estimateLoad(worthSteps(base, ranged)).score;
  const now = estimateLoad(worthSteps({ steps, range }, ranged));
  const fair = XP_MULTIPLIER[now.load];
  const before = base.xpMultiplier ?? 1;
  if (now.score === was) return before;
  return now.score > was ? Math.max(before, fair) : Math.min(before, fair);
}

/** The session a draft stands for. Without any change it is simply the original again. */
export function applyDraft(base: Session, draft: Draft, name?: string | null): Session {
  const ranged = !!draft.range;
  const steps = stepsOf(base, draft);
  const untouched = ranged ? same(draft.range, base.range) : same(steps, stepsOf(base, draftOf(base)));
  const title = name?.trim() || nameFor(base, draft);
  if (untouched && title === base.name) return base;
  const range = untouched ? base.range : (draft.range ?? rangeOfSteps(steps));
  // The standard easy or long run is only a range, so it needs no identity of its own.
  if (ranged && !base.variantId && title === base.name) return { ...base, steps, range };
  return {
    ...base,
    name: title,
    summary: untouched || !/\d/.test(base.summary) ? base.summary : CATALOG[base.type].purpose,
    steps: untouched ? base.steps : steps,
    range,
    xpMultiplier: untouched ? base.xpMultiplier : ranged && !base.variantId ? undefined : worthOf(base, steps, range, ranged),
    variantId: `tweak-${rootId(base.variantId) ?? STANDARD}-${hash(JSON.stringify([title, steps, range]))}`,
  };
}

/** What applyDraft would call it, before the runner names it. */
export const autoName = (base: Session, draft: Draft) => nameFor(base, draft);

/** A workout the runner owns. */
export function ownWorkout(s: Session, built = false): SessionPick & { type: WorkoutType } {
  const ranged = isRangeRun(s.type, s.steps);
  return {
    id: `custom-${s.type}-${hash(JSON.stringify([s.name, s.steps, s.range]))}`,
    type: s.type,
    name: s.name,
    summary: `Your own ${CATALOG[s.type].label.toLowerCase()}.`,
    steps: s.steps,
    xpMultiplier: built ? XP_MULTIPLIER[estimateLoad(worthSteps(s, ranged)).load] : (s.xpMultiplier ?? 1),
    range: s.range,
  };
}

// Sessions from elsewhere in the app ----------------------------------------------

export const ofVariant = (v: WorkoutVariant): Session => ({ type: v.type, name: v.name, summary: v.summary, steps: v.steps, range: rangeOfSteps(v.steps), xpMultiplier: v.xpMultiplier, variantId: v.id });
export const ofOwn = (c: SessionPick & { type: WorkoutType }): Session => ({ type: c.type, name: c.name, summary: c.summary ?? '', steps: c.steps, range: c.range ?? rangeOfSteps(c.steps), xpMultiplier: c.xpMultiplier, variantId: c.id });
export const ofPlanned = (w: PlannedWorkout): Session => ({ type: w.type, name: w.title, summary: w.purpose, steps: w.steps, range: w.range, xpMultiplier: w.xpMultiplier, variantId: w.variantId });
export const standardSession = (type: WorkoutType, range: Range): Session => ({ type, name: CATALOG[type].label, summary: CATALOG[type].purpose, steps: buildSteps(type, range), range });

/** The original behind a planned run: what "Reset" goes back to. */
export function originalOf(w: PlannedWorkout, own: (SessionPick & { type: WorkoutType })[], sizing: Sizing, goal: Goal): Session {
  const id = rootId(w.variantId);
  const library = id && variantById(id);
  if (library) return ofVariant(library);
  const mine = own.find((c) => c.id === id);
  if (mine) return ofOwn(mine);
  return id === STANDARD ? standardSession(w.type, defaultRange(w.type, sizing, goal)) : ofPlanned(w);
}

export const pickOf = (s: Session): SessionPick | undefined =>
  s.variantId ? { id: s.variantId, name: s.name, summary: s.summary, steps: s.steps, xpMultiplier: s.xpMultiplier ?? 1, range: s.range } : undefined;

/** Total minutes of a session, using the middle of a range. */
export const sessionMinutes = (s: Session) => variantMinutes(s.steps);

// Checking a session against the week ------------------------------------------------

function placed(plan: Plan, goal: Goal, weekIndex: number, date: string, s: Session): Plan {
  const added = addWorkout(plan, weekIndex, date, s.type, s.range, goal, pickOf(s));
  const known = new Set(plan.workouts.map((w) => w.id));
  return { ...added, workouts: added.workouts.map((w) => (known.has(w.id) ? w : { ...w, range: s.range })) };
}

/** How a session would land on a day. */
export const judgeOnDay = (input: CheckInput, weekIndex: number, date: string, s: Session): Judged =>
  judgeChange(input, placed(input.plan, input.goal, weekIndex, date, s), weekIndex);

export interface Company {
  date: string;
  session: Session;
}

const MOSTLY_EASY = 'A1';
const MAX_COMPANY = 3;

/**
 * A hard session in a week without enough easy running can't stand alone. This
 * finds the easy runs that would make room for it, on the runner's own days
 * first. The rule itself never bends: undefined when no such week exists.
 */
export function companyFor(input: CheckInput, weekIndex: number, date: string, s: Session, sizing: Sizing, today: string): Company[] | undefined {
  const { plan, goal } = input;
  let next = placed(plan, goal, weekIndex, date, s);
  if (judgeChange(input, next, weekIndex).ruleId !== MOSTLY_EASY) return undefined;
  const free = Array.from({ length: 7 }, (_, i) => addDays(plan.weeks[weekIndex].startDate, i))
    .filter((d) => d >= today && d !== date && !plan.workouts.some((w) => w.date === d) && !(input.runs ?? []).some((r) => r.date === d))
    .sort((a, b) => Number(goal.habit.days.includes(weekday(b))) - Number(goal.habit.days.includes(weekday(a))) || Math.abs(daysBetween(date, b)) - Math.abs(daysBetween(date, a)));
  const company: Company[] = [];
  for (const d of free.slice(0, MAX_COMPANY)) {
    const session = standardSession('easy', safeRange(input, weekIndex, d, defaultRange('easy', sizingFor(input, weekIndex, sizing), goal)));
    company.push({ date: d, session });
    next = placed(next, goal, weekIndex, d, session);
    const { verdict, ruleId } = judgeChange(input, next, weekIndex);
    if (verdict !== 'blocked') return company;
    if (ruleId !== MOSTLY_EASY) return undefined;
  }
  return undefined;
}

/** How a planned run would look with changes: judged as if it were new on its day, so old warnings still show. */
export function judgeEdit(input: CheckInput, w: PlannedWorkout, s: Session): Judged {
  const without: CheckInput = { ...input, plan: removeWorkout(input.plan, w.id) };
  const judge = (x: Pick<Session, 'steps' | 'range'>) =>
    judgeChange(without, { ...input.plan, workouts: input.plan.workouts.map((o) => (o.id === w.id ? { ...o, steps: x.steps, range: x.range } : o)) }, w.weekIndex);
  const next = judge(s);
  if (next.verdict !== 'blocked') return next;
  const now = judge(w);
  const eased = estimateLoad(s.steps).score <= estimateLoad(w.steps).score && variantMinutes(s.steps) <= variantMinutes(w.steps);
  return now.ruleId === next.ruleId && eased ? { ...next, verdict: 'warn' } : next;
}

/** The longest a new run may be on a day, in minutes, or undefined when there is nothing to compare with. */
export function longestAllowed(input: CheckInput, weekIndex: number, date: string): number | undefined {
  const longest = longestBefore(input.plan, input.runs ?? [], date, weekIndex, input.runner);
  const room = roomLeft(input, weekIndex);
  const most = Math.min(longest > 0 ? longest * 1.1 : Infinity, room ? room * minPerKm(input.runner) : Infinity);
  return Number.isFinite(most) ? Math.floor(most) : undefined;
}
