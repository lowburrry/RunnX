/**
 * Weekly distance: what a runner usually covers, the range that suits each
 * week, and how a planned week adds up against it. It learns from the last few
 * real weeks and falls back to the distance given at sign-up.
 *
 * The evidence behind weekly growth is thin (see code B2), so the range is
 * coaching practice: hold steady or add about 10%, ease off every fourth week,
 * and roughly halve before a race.
 */
import { isSimulated } from './abilityEngine';
import { expandSteps } from './catalog';
import { addDays, daysBetween, mondayOf, todayISO } from './dates';
import { DEFAULT_WEEKLY_KM } from './planEngine';
import type { FinishedRun, Goal, Plan, PlannedWorkout, RaceDistance, Runner, Week } from './types';

/** A runner whose easy pace may be known from their own runs. */
export interface Paced {
  /** Seconds per km, from the runner's own easy runs or a timed effort. */
  easyPaceSec?: number;
}

/** Easy minutes per km when a runner has no easy pace yet. A rough guess by experience. */
const TYPICAL_PACE: Record<Runner['experience'], number> = { none: 8, some: 6.5, lots: 6 };
export const minPerKm = (r?: Paced & Partial<Pick<Runner, 'experience'>>) => (r?.easyPaceSec ? r.easyPaceSec / 60 : TYPICAL_PACE[r?.experience ?? 'some']);

/** Speed next to an easy run at each intensity, walks and jogs included. */
const SPEED: Record<number, number> = { 1: 0.8, 2: 1, 3: 1.15, 4: 1.22, 5: 1.32 };

/** How far a planned run is likely to go, in km. Timed runs are estimated from the runner's easy pace. */
export function kmOf(w: Pick<PlannedWorkout, 'range' | 'steps'>, perKm: number): number {
  const mid = (w.range.min + w.range.max) / 2;
  if (w.range.unit === 'km') return mid;
  let time = 0;
  let far = 0;
  for (const s of expandSteps(w.steps)) {
    const speed = SPEED[s.intensity] / perKm;
    const km = s.unit === 'km' ? s.value : s.unit === 'm' ? s.value / 1000 : (s.unit === 's' ? s.value / 60 : s.value) * speed;
    far += km;
    time += km / speed;
  }
  return time > 0 ? (mid * far) / time : mid / perKm;
}

export const runKm = (r: Pick<FinishedRun, 'distanceKm' | 'durationMin'>, perKm: number) => (r.distanceKm > 0 ? r.distanceKm : r.durationMin / perKm);

export type WeekKind = 'steady' | 'build' | 'lighter' | 'taper' | 'recovery' | 'comeback';

export interface WeekMileage {
  /** Monday. */
  start: string;
  /** Position in the plan; weeks before it have none. */
  index?: number;
  kind: WeekKind;
  /** What the runner has been covering lately, in km. Undefined when nothing is known. */
  usual?: number;
  /** Training already run, and still planned, in km. The race itself is left out. */
  done: number;
  planned: number;
  total: number;
  /** Runs behind the total. */
  count: number;
  /** The range that suits this week. Runners who train by time have none. */
  range?: { min: number; max: number };
  /** More than this isn't saved (codes B2 and E1). */
  limit?: number;
  /** The biggest week of the block, for a taper to ease down from. */
  peak?: number;
  /** What a typical week like this comes to. */
  aim?: number;
}

export interface MileageInput {
  plan: Plan;
  goal: Goal;
  runner: Paced & Pick<Runner, 'experience'> & Partial<Pick<Runner, 'weeklyKm'>>;
  runs?: FinishedRun[];
  today?: string;
}

/** Weekly distance worth building to, in km. Runners already above it hold what they have. */
const PEAK_KM: Record<RaceDistance, number> = { '5k': 40, '10k': 50, half: 60, marathon: 75 };
/** Share of the usual distance in the weeks that begin within so many days after a race. */
const AFTER_RACE: Record<RaceDistance, { days: number; min: number; max: number }> = {
  '5k': { days: 3, min: 0.6, max: 0.9 },
  '10k': { days: 3, min: 0.6, max: 0.9 },
  half: { days: 7, min: 0.4, max: 0.7 },
  marathon: { days: 14, min: 0.2, max: 0.5 },
};
const MAX_JUMP = 1.3;
/** Small weeks need room for one more short run, whatever the percentage says. */
const ROOM_KM = 3;
/** Three short runs always fit. */
const SMALLEST_LIMIT_KM = 6;
/** A taper week keeps at most this share of the biggest week (code E1). */
const TAPER_MOST = 0.65;
const GROWTH = 1.1;
/** A typical block uses about half of the growth allowed. */
const AIM_GROWTH = 1.06;
/** A week more than this above the next biggest is an outlier. */
const STAND_OUT = 1.15;
/** Weekly step while coming back to a distance the runner already knew. */
const REBUILD = 1.25;
const LOOK_BACK = 4;
/** Anything faster is a ride or a GPS slip. */
const FASTEST_MIN_PER_KM = 2.5;

const byWeek = new WeakMap<FinishedRun[], Map<string, FinishedRun[]>>();
function runsByWeek(runs: FinishedRun[]): Map<string, FinishedRun[]> {
  let map = byWeek.get(runs);
  if (!map) {
    map = new Map();
    for (const r of runs) {
      if (isSimulated(r) || (r.distanceKm > 0 && r.durationMin / r.distanceKm < FASTEST_MIN_PER_KM)) continue;
      const week = mondayOf(r.date);
      map.set(week, [...(map.get(week) ?? []), r]);
    }
    byWeek.set(runs, map);
  }
  return map;
}

/** The biggest of the last weeks, as long as another one comes near it. A light week can't pull it down, and one huge week can't lift it far. */
function normalOf(weeks: number[]): { usual: number; steady: number } | undefined {
  const [a, b = a] = [...weeks].sort((x, y) => y - x);
  if (a === undefined) return undefined;
  const usual = Math.min(a, b * STAND_OUT);
  return { usual, steady: (usual + b) / 2 };
}

const roundRange = (min: number, max: number) => {
  const lo = Math.max(1, Math.round(min));
  return { min: lo, max: Math.max(lo + 1, Math.round(max)) };
};

/** Every week from the first run or the start of the plan up to a week of the plan. */
export function mileageWeeks({ plan, goal, runner, runs = [], today = todayISO() }: MileageInput, upTo = plan.weeks.length - 1): WeekMileage[] {
  const perKm = minPerKm(runner);
  const timed = runner.experience === 'none';
  const stated = runner.experience === 'none' ? undefined : runner.weeklyKm || DEFAULT_WEEKLY_KM[runner.experience];
  const done = runsByWeek(runs);
  const race = goal.race;
  const inBlock = (w?: Week) => !!w && !!race && race.date >= w.startDate && w.index >= (plan.blockStart ?? 0);
  const last = plan.weeks[upTo]?.startDate ?? mondayOf(today);
  const first = [...done.keys()].reduce((a, b) => (b < a ? b : a), plan.startDate);

  const out: WeekMileage[] = [];
  const known: number[] = [];
  let ceiling: number | undefined;
  let peak = 0;
  /** The usual distance before two or more weeks off, until the runner is back there. */
  let beforeBreak: number | undefined;
  for (let start = first; start <= last; start = addDays(start, 7)) {
    const week = start < plan.startDate ? undefined : plan.weeks[Math.round(daysBetween(plan.startDate, start) / 7)];
    const ended = addDays(start, 6) < today;
    const own = plan.workouts.filter((w) => w.weekIndex === week?.index);
    const raceRuns = new Set(own.filter((w) => w.type === 'timetrial').map((w) => w.finishedRunId));
    const ran = (done.get(start) ?? []).filter((r) => !raceRuns.has(r.id) && !(r.isRace && r.date === race?.date));
    const open = ended ? [] : own.filter((w) => w.type !== 'timetrial' && !w.finishedRunId && w.date >= today);
    const doneKm = ran.reduce((t, r) => t + runKm(r, perKm), 0);
    const plannedKm = open.reduce((t, w) => t + kmOf(w, perKm), 0);
    const total = doneKm + plannedKm;
    const count = ran.length + open.length;

    const recent = known.slice(-LOOK_BACK);
    const away = known.length >= 2 && known.slice(-2).every((km) => km === 0);
    const before = known.filter((km) => km > 0).slice(-LOOK_BACK);
    const sample = away ? before : recent.filter((km) => km > 0);
    if (stated && known.length < LOOK_BACK && sample.length < 2) sample.push(stated);
    const normal = normalOf(sample);
    if (normal && away) beforeBreak = normal.usual;
    let usual = normal && normal.usual / (away ? 2 : 1);
    if (beforeBreak && usual && !away) {
      usual = Math.max(usual, Math.min(beforeBreak, (known.at(-1) ?? 0) * REBUILD));
      if (usual >= beforeBreak * 0.95) beforeBreak = undefined;
    }

    const item: WeekMileage = { start, index: week?.index, kind: 'steady', usual, done: doneKm, planned: plannedKm, total, count };
    if (!normal || !usual) {
      if (total > 0) known.push(total);
      out.push(item);
      continue;
    }
    let limit = away ? normal.usual : Math.max(normal.steady * MAX_JUMP, beforeBreak ?? 0, usual + ROOM_KM, timed ? ((week?.targetRuns ?? 3) * 30) / perKm : 0);
    const inside = inBlock(week);
    if (inside && ceiling === undefined) ceiling = Math.max(usual * 1.25, Math.min(usual * 2, PEAK_KM[race!.distance]));
    const top = Math.min(Math.max(usual * GROWTH, usual + 2), inside ? Math.max(usual, ceiling!) : Infinity);
    const since = race ? daysBetween(race.date, start) : 0;
    const after = race && since > 0 && since <= AFTER_RACE[race.distance].days ? AFTER_RACE[race.distance] : undefined;

    let range = { min: usual * 0.85, max: top };
    let aim = usual;
    if (after) {
      item.kind = 'recovery';
      range = { min: usual * after.min, max: usual * after.max };
      aim = (range.min + range.max) / 2;
    } else if (inside && week!.phase === 'taper') {
      item.kind = 'taper';
      const from = peak || usual;
      const raceWeek = start === mondayOf(race!.date);
      const short = plan.weeks[week!.index - 1]?.phase !== 'taper';
      const share = !raceWeek ? { min: 0.5, max: 0.64 } : short ? { min: 0.4, max: 0.6 } : { min: 0.3, max: 0.5 };
      range = { min: from * share.min, max: from * share.max };
      item.peak = from;
      limit = Math.max(from * TAPER_MOST, SMALLEST_LIMIT_KM);
      aim = (range.min + range.max) / 2;
    } else if (away) {
      item.kind = 'comeback';
      range = { min: usual * 0.8, max: usual * 1.2 };
    } else if (week?.isRecovery) {
      item.kind = 'lighter';
      range = { min: usual * 0.6, max: usual * 0.8 };
      aim = usual * 0.72;
    } else if (inside) {
      item.kind = 'build';
      range = { min: usual * 0.9, max: top };
      aim = Math.min(usual * AIM_GROWTH, top);
    }
    item.limit = limit;
    if (!timed) {
      item.range = roundRange(range.min, range.max);
      item.aim = aim;
    }
    out.push(item);

    // The week of sign-up is often cut short, so what the runner told us still counts for it.
    const counted = ended ? (start === plan.startDate ? Math.max(total, stated ?? 0) : total) : count >= (week?.targetRuns ?? 1) ? total : Math.max(total, aim);
    known.push(counted);
    if (inside && week!.phase !== 'taper') peak = Math.max(peak, counted);
  }
  return out;
}

export const mileageOf = (input: MileageInput, weekIndex: number): WeekMileage | undefined => mileageWeeks(input, weekIndex).find((w) => w.index === weekIndex);
