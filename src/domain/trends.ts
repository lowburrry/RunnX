/**
 * What a runner can do now and how it is changing, read from their real runs.
 * Every number here comes from a run or is left out. Pure functions.
 */
import { estimateVdot, heartRateReserve, isSimulated, isTimedEffort, knownMaxHr, oddRuns, ownEasyPace, predictRaceTime, runLoad, steadyVdot, timedPart, timedVdot, toSample, type PaceRange, type RunSample } from './abilityEngine';
import { addDays, daysBetween, mondayOf, prettyDate } from './dates';
import { hardMinutes, isHard } from './guardrails';
import { mileageWeeks, minPerKm, runKm, type MileageInput, type WeekKind } from './mileage';
import type { FinishedRun, Plan, Unit, WeekResult, WeekStatus } from './types';

/** Runs needed before trends say anything. */
export const TREND_RUNS = 4;
/** Weeks on the weekly distance chart, and on the smaller ones. */
export const MILEAGE_WEEKS = 12;
const WEEKS = 8;
const AWAY_DAYS = 14;

export type TrendId = 'pace' | 'load' | 'easy' | 'consistency';

export interface TrendWeek {
  start: string;
  /** Median pace of easy runs, s per km. Null in a week without one. */
  pace: number | null;
  /** Training load in points, where an hour at a comfortably hard effort is about 100. Null when too few runs were rated. */
  load: number | null;
  /** The average load of the four weeks before it. */
  usualLoad: number | null;
  /** Share of running time spent easy, 0 to 1. Null when too little is known. */
  easyShare: number | null;
  runs: number;
  target: number | null;
  status: WeekStatus | null;
}

export interface MileageWeek {
  start: string;
  /** Distance run, races included. Minutes when the runner logs by time (see Mileage.unit). */
  done: number;
  /** Still planned this week. */
  planned: number;
  range?: { min: number; max: number };
  kind?: WeekKind;
  runs: number;
  minutes: number;
  /** Runs without a distance, estimated from the runner's easy pace. */
  estimated: number;
}

export interface Mileage {
  unit: Unit;
  /** Always the same number of weeks, the current one last. Weeks before the first run are empty. */
  weeks: MileageWeek[];
  /** The last full week, next to the average of up to four before it. */
  change?: { last: number; average: number; weeks: number };
}

export interface FiveK {
  /** Seconds, quick end first. */
  low: number;
  high: number;
  basis: string;
  /** What would make it better, when a timed effort would. */
  sharpen?: string;
  caution?: string;
}

export interface Picture {
  /** The runs behind it, oldest first: simulated ones and ones that don't look like running are left out. */
  runs: FinishedRun[];
  count: number;
  /** Runs left out because they didn't look like running. */
  leftOut: number;
  /** Two weeks or more without a run, now or just before the latest run. */
  away: boolean;
  /** The runner has already started again after the break. */
  back: boolean;
  unit: Unit;
  longest: { value: number; date: string; nonstop: boolean; walked: boolean } | null;
  /** An earlier longest run that the current one beats. */
  before: { value: number; when: string } | null;
  easyPace: PaceRange | null;
  fiveK: FiveK | null;
  weeks: TrendWeek[];
  mileage: Mileage;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const clock = (sec: number) => {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
export const amount = (v: number, unit: Unit) => (unit === 'km' ? `${Math.round(v * 10) / 10} km` : `${Math.round(v)} min`);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function fiveK(samples: RunSample[], today: string, longestKm: number): FiveK | null {
  const est = estimateVdot(samples, today);
  if (est.vdot === null) return null;
  const mid = predictRaceTime(est.vdot, 5);
  const races = est.samples.filter((s) => s.kind === 'race');
  const timed = samples
    .filter((s) => !s.simulated && isTimedEffort(s) && races.some((race) => race.date === s.date && race.vdot === timedVdot(s)))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const others = est.samples.filter((s) => s.kind !== 'race').length;
  const fresh = timed && daysBetween(timed.date, today) <= 60;
  const spread = fresh ? 0.03 : timed || est.samples.filter((s) => s.kind === 'heart-rate').length >= 3 ? 0.06 : 0.1;
  const step = fresh ? 15 : 30;
  const part = timed && timedPart(timed);
  const basis = part
    ? `Based on your ${Math.round(part.distanceKm * 10) / 10} km in ${clock(part.durationMin * 60)} on ${prettyDate(timed.date)}${est.samples.length > 1 ? ` and ${plural(est.samples.length - 1, 'other run')}` : ''}.`
    : `Based on the pace and effort of ${plural(others, 'run')}, with no timed effort yet. That’s why the range is wide.`;
  const caution = longestKm < 4.5 ? 'You haven’t run 5 km in one go yet, so take it as a rough guide.' : undefined;
  const sharpen = fresh ? undefined : 'A timed 3 km would narrow it down, whenever you fancy one.';
  return { low: Math.floor((mid * (1 - spread)) / step) * step, high: Math.ceil((mid * (1 + spread)) / step) * step, basis, sharpen, caution };
}

/** Minutes of a run at an easy effort, or null when nothing says how hard it was. */
function easyMinutes(run: FinishedRun, sample: RunSample, plan: Plan | null): number | null {
  if (run.steps?.some((s) => s.sec > 0)) return run.steps.reduce((t, s) => t + (s.intensity <= 2 ? s.sec / 60 : 0), 0);
  if (run.isRace) return 0;
  const planned = plan?.workouts.find((w) => w.id === run.plannedWorkoutId);
  const type = planned?.type ?? run.kind;
  if (planned && type && (isHard({ type }) || type === 'longpace')) return Math.max(0, run.durationMin - hardMinutes(planned));
  if (run.effort !== undefined) return run.effort <= 2 ? run.durationMin : 0;
  return type && !isHard({ type }) && sample.workoutType !== 'longpace' ? run.durationMin : null;
}

interface Known {
  value: number | null;
  minutes: number;
}
/** Most of a week's running time has to be known before the week says anything. */
const KNOWN_SHARE = 0.6;
function mostlyKnown(xs: Known[]): Known[] | null {
  const known = xs.filter((x) => x.value !== null);
  const time = (ys: Known[]) => ys.reduce((t, y) => t + y.minutes, 0);
  return known.length && time(known) >= time(xs) * KNOWN_SHARE ? known : null;
}
/** Adds a week up, filling the few unknown runs in at the rate of the known ones. */
function total(xs: Known[]): number | null {
  const known = mostlyKnown(xs);
  if (!known) return null;
  const time = known.reduce((t, x) => t + x.minutes, 0);
  return (known.reduce((t, x) => t + (x.value as number), 0) / time) * xs.reduce((t, x) => t + x.minutes, 0);
}
function easyShareOf(xs: Known[]): number | null {
  const known = mostlyKnown(xs);
  return known && known.reduce((t, x) => t + (x.value as number), 0) / known.reduce((t, x) => t + x.minutes, 0);
}

const mean = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;

function mileageOf(runs: FinishedRun[], input: MileageInput, today: string): Mileage {
  const thisWeek = mondayOf(today);
  const timed = input.runner.experience === 'none';
  const unit: Unit = timed && runs.some((r) => !(r.distanceKm > 0)) ? 'min' : 'km';
  const perKm = minPerKm(input.runner);
  const plan = new Map(mileageWeeks({ ...input, runs }, input.plan.weeks.findLastIndex((w) => w.startDate <= today)).map((w) => [w.start, w]));
  const first = runs[0] ? mondayOf(runs[0].date) : thisWeek;
  const weeks = Array.from({ length: MILEAGE_WEEKS }, (_, i): MileageWeek => {
    const start = addDays(thisWeek, -7 * (MILEAGE_WEEKS - 1 - i));
    const here = runs.filter((r) => mondayOf(r.date) === start);
    const known = start < first ? undefined : plan.get(start);
    const minutes = here.reduce((t, r) => t + r.durationMin, 0);
    return {
      start,
      done: unit === 'min' ? minutes : here.reduce((t, r) => t + runKm(r, perKm), 0),
      planned: unit === 'km' && start === thisWeek && !timed ? known?.planned ?? 0 : 0,
      range: known?.range,
      kind: known?.kind,
      runs: here.length,
      minutes,
      estimated: unit === 'km' ? here.filter((r) => !(r.distanceKm > 0)).length : 0,
    };
  });
  const full = weeks.slice(0, -1).filter((w) => w.start >= first);
  const before = full.slice(-5, -1);
  return { unit, weeks, change: before.length >= 2 ? { last: full.at(-1)!.done, average: mean(before.map((w) => w.done)), weeks: before.length } : undefined };
}

export function runnerPicture({ runs, results, input, today }: { runs: FinishedRun[]; results: WeekResult[]; input: Omit<MileageInput, 'plan'> & { plan: Plan | null }; today: string }): Picture {
  const { plan } = input;
  const typeOf = (r: FinishedRun) => plan?.workouts.find((w) => w.id === r.plannedWorkoutId)?.type;
  const all = runs.filter((r) => r.date <= today && !isSimulated(r) && r.durationMin > 0);
  const samples = all.map((r) => toSample(r, typeOf(r)));
  const odd = oddRuns(samples, today);
  const mine = all.map((run, i) => ({ run, sample: samples[i] })).filter((x) => !odd.has(x.sample)).sort((a, b) => a.run.date.localeCompare(b.run.date));
  const dates = mine.map((x) => x.run.date);
  const n = dates.length;
  const offNow = n > 0 && daysBetween(dates[n - 1], today) >= AWAY_DAYS;
  const back = !offNow && [n - 1, n - 2].some((i) => i >= 1 && daysBetween(dates[i - 1], dates[i]) >= AWAY_DAYS);

  const thisWeek = mondayOf(today);
  const oldest = addDays(thisWeek, -7 * (WEEKS - 1));
  const start = n && mondayOf(dates[0]) > oldest ? mondayOf(dates[0]) : oldest;
  // Someone who logs any runs by time only is measured in minutes throughout, so the weeks compare.
  const unit: Unit = mine.some((x) => x.run.date >= start && !(x.run.distanceKm > 0)) ? 'min' : 'km';
  const size = (r: FinishedRun) => (unit === 'km' ? r.distanceKm : r.durationMin);
  const top = (xs: typeof mine) => xs.reduce<(typeof mine)[number] | null>((m, x) => (!m || size(x.run) > size(m.run) ? x : m), null);

  const easyPace = ownEasyPace(samples, today) ?? (offNow || back ? ownEasyPace(samples, dates[n - 1] ?? today) : null);
  const maxHr = knownMaxHr(samples);
  const loadOf = (x: (typeof mine)[number]) => (x.run.effort || heartRateReserve(x.sample, maxHr) !== null ? runLoad(x.sample, null, maxHr) : null);
  const weeks: TrendWeek[] = [];
  for (let w = start; w <= thisWeek; w = addDays(w, 7)) {
    const end = addDays(w, 6);
    const here = mine.filter((x) => x.run.date >= w && x.run.date <= end);
    const easy = here.filter((x) => steadyVdot(x.sample) !== null && (x.run.effort !== undefined ? x.run.effort <= 2 : x.sample.workoutType === 'easy' || x.sample.workoutType === 'long'));
    const result = results.find((r) => r.week.startDate === w);
    weeks.push({
      start: w,
      pace: easy.length ? median(easy.map((x) => (x.run.durationMin * 60) / x.run.distanceKm)) : null,
      load: total(here.map((x) => ({ value: loadOf(x), minutes: x.run.durationMin }))),
      usualLoad: null,
      easyShare: easyShareOf(here.map((x) => ({ value: easyMinutes(x.run, x.sample, plan), minutes: x.run.durationMin }))),
      runs: result?.done ?? here.length,
      target: result?.week.targetRuns ?? null,
      status: result?.status ?? null,
    });
  }

  weeks.forEach((w, i) => {
    const known = weeks.slice(Math.max(0, i - 4), i).map((x) => x.load).filter((x): x is number => x !== null);
    if (known.length >= 2) w.usualLoad = mean(known);
  });

  // Before a break, "now" means the weeks that led up to it.
  const ref = offNow ? dates[n - 1] : today;
  const recent = top(mine.filter((x) => daysBetween(x.run.date, ref) < 28)) ?? top(mine);
  const earlier = top(mine.filter((x) => daysBetween(x.run.date, today) >= 28 && daysBetween(x.run.date, today) < 56));
  const first = mine[0];
  const beats = (x: (typeof mine)[number] | null | undefined) => !!recent && !!x && size(x.run) > 0 && size(recent.run) >= size(x.run) * 1.05;
  const before =
    offNow || back || n < TREND_RUNS ? null : earlier ? (beats(earlier) ? { value: size(earlier.run), when: 'A month ago' } : null) : beats(first) ? { value: size(first.run), when: 'On your first run' } : null;

  const longestKm = mine.reduce((m, x) => Math.max(m, x.run.distanceKm), 0);
  return {
    runs: mine.map((x) => x.run),
    count: n,
    leftOut: odd.size,
    away: offNow || back,
    back,
    unit,
    longest: recent && {
      value: size(recent.run),
      date: recent.run.date,
      nonstop: recent.run.movingMin !== undefined && recent.run.movingMin >= recent.run.durationMin * 0.97,
      walked: recent.sample.workoutType === 'runwalk',
    },
    before,
    easyPace,
    fiveK: offNow || back ? null : fiveK(samples, today, longestKm),
    weeks,
    mileage: plan ? mileageOf(mine.map((x) => x.run), { ...input, plan }, today) : { unit: 'km', weeks: [] },
  };
}

/** The weeks a trend has a value for. */
export const weeksWith = (p: Picture, id: 'pace' | 'load' | 'easyShare') => p.weeks.filter((w) => w[id] !== null);

const distanceText = (v: number, unit: Unit) => (unit === 'km' && v >= 10 ? `${Math.round(v)} km` : amount(v, unit));

/** One plain sentence on how the last full week compares. */
export function mileageTakeaway({ change, unit }: Mileage): string | null {
  if (!change) return null;
  const { last, average, weeks } = change;
  const usual = `the ${distanceText(average, unit)} you averaged over the ${weeks} weeks before`;
  if (last === 0) return `No runs last week. You averaged ${distanceText(average, unit)} over the ${weeks} weeks before.`;
  const off = last - average;
  if (Math.abs(off) < Math.max(average * 0.05, unit === 'km' ? 0.5 : 5)) return `Last week you ran ${distanceText(last, unit)}, right around ${usual}.`;
  return `Last week you ran ${distanceText(last, unit)}, ${distanceText(Math.abs(off), unit)} ${off > 0 ? 'more' : 'less'} than ${usual}.`;
}

/** Average share of easy running over the last four weeks with one, in percent. */
export const recentEasy = (p: Picture) => Math.round(mean(weeksWith(p, 'easyShare').slice(-4).map((w) => w.easyShare as number)) * 100);

/** One plain sentence about a trend, or null when there isn't enough to say. */
export function takeaway(id: TrendId, p: Picture): string | null {
  const { weeks } = p;
  if (id === 'pace') {
    const pts = weeksWith(p, 'pace');
    if (pts.length < 2) return null;
    const half = Math.min(2, Math.floor(pts.length / 2));
    const pace = (xs: TrendWeek[]) => mean(xs.map((w) => w.pace as number));
    const quicker = Math.round(pace(pts.slice(0, half)) - pace(pts.slice(-half)));
    if (quicker >= 5) return `About ${quicker} seconds per km quicker, and it still feels easy.`;
    if (quicker <= -5) return 'A little slower lately. Heat, hills and tired legs all do that.';
    return 'Holding steady. Easy pace moves slowly, over months.';
  }
  if (id === 'load') {
    const last = weeks.at(-2);
    if (!last?.load || !last.usualLoad) return null;
    const ratio = last.load / last.usualLoad;
    if (ratio > 1.3) return 'Last week was a lot more than your usual. An easier one now helps it sink in.';
    if (ratio < 0.7) return 'Last week was lighter than your usual. Good if you planned it.';
    return 'Last week was close to your usual. That’s how fitness builds.';
  }
  if (id === 'easy') {
    if (weeksWith(p, 'easyShare').length < 2) return null;
    const share = recentEasy(p);
    return share >= 75 ? `About ${share}% of your recent running was easy. That’s right where it should be.` : `About ${share}% of your recent running was easy. Slowing a run or two down gets you closer to 80%.`;
  }
  const past = weeks.filter((w) => w.status && w.status !== 'in-progress' && w.status !== 'upcoming' && w.status !== 'paused');
  if (!past.length) return 'Your first full week is still going.';
  return `You kept ${past.filter((w) => w.status === 'kept').length} of your last ${plural(past.length, 'full week')}.`;
}
