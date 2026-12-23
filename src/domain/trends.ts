/**
 * What a runner can do now and how it is changing, read from their real runs.
 * Every number here comes from a run or is left out. Pure functions.
 */
import { estimateVdot, isSimulated, isTimedEffort, oddRuns, ownEasyPace, predictRaceTime, steadyVdot, timedPart, timedVdot, toSample, type PaceRange, type RunSample } from './abilityEngine';
import { addDays, daysBetween, mondayOf, prettyDate } from './dates';
import type { FinishedRun, Plan, Unit, WeekResult, WeekStatus } from './types';

/** Runs needed before trends say anything. */
export const TREND_RUNS = 4;
const WEEKS = 8;
const AWAY_DAYS = 14;

export type TrendId = 'longest' | 'pace' | 'distance' | 'consistency';

export interface TrendWeek {
  start: string;
  longest: number;
  /** Median pace of easy runs, s per km. Null in a week without one. */
  pace: number | null;
  distance: number;
  /** Size of the runs planned that week, in the same unit. Null when nothing was planned. */
  planned: number | null;
  runs: number;
  target: number | null;
  status: WeekStatus | null;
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

export function runnerPicture({ runs, plan, results, today }: { runs: FinishedRun[]; plan: Plan | null; results: WeekResult[]; today: string }): Picture {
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
  const minPerKm = easyPace ? (easyPace.min + easyPace.max) / 120 : 6.5;
  const weeks: TrendWeek[] = [];
  for (let w = start; w <= thisWeek; w = addDays(w, 7)) {
    const end = addDays(w, 6);
    const here = mine.filter((x) => x.run.date >= w && x.run.date <= end);
    const easy = here.filter((x) => steadyVdot(x.sample) !== null && (x.run.effort !== undefined ? x.run.effort <= 2 : x.sample.workoutType === 'easy' || x.sample.workoutType === 'long'));
    const planned = plan?.workouts.filter((p) => p.date >= w && p.date <= end) ?? [];
    const result = results.find((r) => r.week.startDate === w);
    weeks.push({
      start: w,
      longest: here.reduce((m, x) => Math.max(m, size(x.run)), 0),
      pace: easy.length ? median(easy.map((x) => (x.run.durationMin * 60) / x.run.distanceKm)) : null,
      distance: here.reduce((t, x) => t + size(x.run), 0),
      planned: planned.length
        ? planned.reduce((t, p) => {
            const mid = (p.range.min + p.range.max) / 2;
            return t + (p.range.unit === unit ? mid : unit === 'km' ? mid / minPerKm : mid * minPerKm);
          }, 0)
        : null,
      runs: result?.done ?? here.length,
      target: result?.week.targetRuns ?? null,
      status: result?.status ?? null,
    });
  }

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
  };
}

export const paceWeeks = (p: Picture) => p.weeks.filter((w) => w.pace !== null);

/** One plain sentence about a trend, or null when there isn't enough to say. */
export function takeaway(id: TrendId, p: Picture): string | null {
  const { weeks, unit } = p;
  if (id === 'longest') {
    const ran = weeks.filter((w) => w.longest > 0);
    if (ran.length < 2) return ran.length ? 'One week in. The next one gives you something to compare.' : null;
    const change = ran[ran.length - 1].longest - ran[0].longest;
    const best = Math.max(...ran.map((w) => w.longest));
    return change > ran[0].longest * 0.1
      ? `From ${amount(ran[0].longest, unit)} to ${amount(ran[ran.length - 1].longest, unit)} since the week of ${prettyDate(ran[0].start)}.`
      : `Your longest here is ${amount(best, unit)}. Shorter weeks in between are part of the plan.`;
  }
  if (id === 'pace') {
    const pts = paceWeeks(p);
    if (pts.length < 2) return null;
    const half = Math.min(2, Math.floor(pts.length / 2));
    const mean = (xs: TrendWeek[]) => xs.reduce((t, w) => t + (w.pace as number), 0) / xs.length;
    const quicker = Math.round(mean(pts.slice(0, half)) - mean(pts.slice(-half)));
    if (quicker >= 5) return `About ${quicker} seconds per km quicker, and it still feels easy.`;
    if (quicker <= -5) return 'A little slower lately. Heat, hills and tired legs all do that.';
    return 'Holding steady. Easy pace moves slowly, over months.';
  }
  if (id === 'distance') {
    const last = weeks.length > 1 ? weeks[weeks.length - 2] : weeks[0];
    if (!last || !last.distance) return null;
    const name = weeks.length > 1 ? 'Last week' : 'This week';
    return last.planned ? `${name} you ran ${amount(last.distance, unit)}, with about ${amount(last.planned, unit)} planned.` : `${name} you ran ${amount(last.distance, unit)}.`;
  }
  const past = weeks.filter((w) => w.status && w.status !== 'in-progress' && w.status !== 'upcoming' && w.status !== 'paused');
  if (!past.length) return 'Your first full week is still going.';
  return `You kept ${past.filter((w) => w.status === 'kept').length} of your last ${plural(past.length, 'full week')}.`;
}
