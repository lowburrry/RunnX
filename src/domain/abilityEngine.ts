/**
 * Runner ability engine: placement at onboarding, VDOT and training paces,
 * training load (fitness, fatigue, form) and a slowly updating ability profile
 * that remembers what the runner can do. Pure functions, no React Native.
 *
 * Inspirations: Daniels & Gilbert VDOT (Daniels' Running Formula), Riegel race
 * prediction, Banister TRIMP and impulse-response (TrainingPeaks CTL/ATL/TSB),
 * Foster session-RPE, EWMA acute:chronic ratio (Williams 2017), Friel's
 * efficiency factor.
 *
 * Units: distance km, duration min, race time s, pace s/km, speed m/min,
 * heart rate bpm, cadence steps/min, dates ISO yyyy-mm-dd.
 */
import { addDays, daysBetween, mondayOf } from './dates';
import type { FinishedRun, RunnerMode, RunSplit, StepResult, WorkoutType } from './types';

export interface KmRange {
  min: number;
  max: number;
}

/** Pace range in seconds per km. min is the faster end. */
export interface PaceRange {
  min: number;
  max: number;
}

export type Confidence = 'low' | 'medium' | 'high';

/** One finished run, as the engine needs it. */
export interface RunSample {
  /** ISO date, yyyy-mm-dd */
  date: string;
  distanceKm: number;
  durationMin: number;
  /** Average heart rate, bpm. */
  avgHr?: number;
  /** Highest heart rate seen in this run. It is not the runner's own maximum. */
  maxHr?: number;
  /** The runner's own maximum heart rate, when they know it. */
  runnerMaxHr?: number;
  /** Resting heart rate, bpm. 60 is assumed when only maxHr is known. */
  restHr?: number;
  /** Average cadence, steps per minute (both feet). */
  cadence?: number;
  /** 1 (very easy) to 5 (all out), asked after the run. */
  effort?: number;
  isRace?: boolean;
  /** A WorkoutType from types.ts, or 'race'. */
  workoutType?: string;
  steps?: StepResult[];
  splits?: RunSplit[];
  /** Metres lost minus metres gained. */
  netDownhillM?: number;
  /** Made up by a demo or a simulator. Never counts. */
  simulated?: boolean;
}

/** Runs made before the app recorded real GPS have no start time. */
export const isSimulated = (r: Pick<FinishedRun, 'demo' | 'source' | 'startedAt'>) => !!r.demo || (r.source === 'app' && !r.startedAt);

export function toSample(run: FinishedRun, workoutType?: WorkoutType): RunSample {
  return {
    date: run.date,
    distanceKm: run.distanceKm,
    durationMin: run.durationMin,
    avgHr: run.avgHr,
    maxHr: run.maxHr,
    cadence: run.cadence,
    effort: run.effort,
    isRace: run.isRace,
    workoutType: workoutType ?? run.kind,
    steps: run.steps,
    splits: run.splits,
    netDownhillM: run.elevationLossM === undefined || run.elevationGainM === undefined ? undefined : run.elevationLossM - run.elevationGainM,
    simulated: isSimulated(run),
  };
}

const DEFAULT_REST_HR = 60;
const MARATHON_KM = 42.195;
const round = (n: number, step = 1) => Math.round(Math.round(n / step) * step * 1000) / 1000;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const kmr = (min: number, max: number): KmRange => {
  const lo = Math.max(0, round(min, 0.5));
  return { min: lo, max: Math.max(lo, round(max, 0.5)) };
};

/** Oxygen cost of running, ml/kg/min, at speed v in m/min (Daniels & Gilbert 1979). */
export function oxygenCost(speedMPerMin: number): number {
  return -4.6 + 0.182258 * speedMPerMin + 0.000104 * speedMPerMin * speedMPerMin;
}

/** Fraction of VO2max a runner can hold for a race lasting t minutes (Daniels & Gilbert 1979). */
export function sustainableFraction(timeMin: number): number {
  return 0.8 + 0.1894393 * Math.exp(-0.012778 * timeMin) + 0.2989558 * Math.exp(-0.1932605 * timeMin);
}

/** Speed in m/min whose oxygen cost equals vo2 (inverse of oxygenCost). */
export function speedForOxygen(vo2: number): number {
  const a = 0.000104;
  const b = 0.182258;
  return (-b + Math.sqrt(b * b + 4 * a * (vo2 + 4.6))) / (2 * a);
}

/** Daniels VDOT from a race or all-out effort. Most reliable for efforts of about 3.5 min to 4 h. */
export function vdotFromRace(distanceKm: number, timeSec: number): number {
  if (!(distanceKm > 0) || !(timeSec > 0)) return NaN;
  const minutes = timeSec / 60;
  return oxygenCost((distanceKm * 1000) / minutes) / sustainableFraction(minutes);
}

/** Equivalent race time in seconds for a VDOT, solved from the Daniels & Gilbert equations. */
export function predictRaceTime(vdot: number, distanceKm: number): number {
  if (!(vdot > 0) || !(distanceKm > 0)) return NaN;
  let lo = 30;
  let hi = 24 * 3600;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (vdotFromRace(distanceKm, mid) > vdot) lo = mid;
    else hi = mid;
  }
  return Math.round((lo + hi) / 2);
}

/** Riegel (1981) prediction: T2 = T1 x (D2 / D1)^exponent. Used as a cross-check. */
export function riegelPredict(distanceKm: number, timeSec: number, targetKm: number, exponent = 1.06): number {
  return Math.round(timeSec * Math.pow(targetKm / distanceKm, exponent));
}

export interface TrainingPaces {
  easy: PaceRange;
  marathon: PaceRange;
  threshold: PaceRange;
  interval: PaceRange;
  repetition: PaceRange;
}

const paceAt = (vdot: number, fraction: number) => 60000 / speedForOxygen(vdot * fraction);

/**
 * Daniels training paces in s/km. Easy 59 to 74% of VDOT, marathon = predicted
 * marathon pace +-3 s, threshold 83 to 88%, interval 95 to 100%, repetition 104 to 108%.
 */
export function trainingPaces(vdot: number): TrainingPaces {
  const band = (fast: number, slow: number): PaceRange => ({ min: Math.round(paceAt(vdot, fast)), max: Math.round(paceAt(vdot, slow)) });
  const mp = predictRaceTime(vdot, MARATHON_KM) / MARATHON_KM;
  return {
    easy: band(0.74, 0.59),
    marathon: { min: Math.round(mp - 3), max: Math.round(mp + 3) },
    threshold: band(0.88, 0.83),
    interval: band(1.0, 0.95),
    repetition: band(1.08, 1.04),
  };
}

const STEADY_EXCLUDED = new Set(['intervals', 'vo2max', 'hills', 'strides', 'runwalk', 'showup', 'racepace']);
const EFFORT_FRACTION: Record<number, number> = { 1: 0.62, 2: 0.68, 3: 0.78, 4: 0.86 };

const paceOf = (r: RunSample) => (r.durationMin * 60) / r.distanceKm;
const speedOf = (r: RunSample) => (r.distanceKm * 1000) / r.durationMin;

/** Shortest distance that counts as a timed effort, with a little room for GPS. */
export const MIN_TIMED_KM = 2.9;

const hardSteps = (r: RunSample) => (r.steps ?? []).filter((s) => s.kind === 'run' && s.intensity >= 4 && s.distanceKm > 0 && s.sec > 0);
/** Mixes easy and hard steps, so its average pace says little. */
const isStructured = (r: RunSample) => (r.steps ?? []).some((s) => s.intensity >= 3) && (r.steps ?? []).some((s) => s.intensity <= 2);

/**
 * A race, a time trial or a run of 3 km and up rated all out. A run that only
 * landed near race day, or was jogged, is not one.
 */
export function isTimedEffort(r: RunSample): boolean {
  if (r.effort !== undefined && r.effort <= 2) return false;
  if (r.isRace || r.workoutType === 'race') return true;
  const hard = hardSteps(r);
  if (hard.length === 1 && hard[0].intensity === 5 && hard[0].distanceKm >= MIN_TIMED_KM) return true;
  if (r.workoutType === 'timetrial') return hard.length > 0 || (r.effort ?? 0) >= 4;
  return r.effort === 5 && r.distanceKm >= MIN_TIMED_KM && !isStructured(r) && !(r.workoutType && STEADY_EXCLUDED.has(r.workoutType));
}

export interface TimedPart {
  distanceKm: number;
  durationMin: number;
}

/**
 * The part of a timed effort that was run hard. Warm-up and cool-down are left
 * out using the steps, or else the best stretch of 3 or more full km.
 */
export function timedPart(r: RunSample): TimedPart {
  const hard = hardSteps(r).sort((a, b) => b.distanceKm - a.distanceKm)[0];
  if (hard && hard.sec >= 210) return { distanceKm: hard.distanceKm, durationMin: hard.sec / 60 };
  let best: TimedPart = { distanceKm: r.distanceKm, durationMin: r.durationMin };
  const full = (r.splits ?? []).slice(0, Math.floor(r.distanceKm)).map((s) => s.sec / 60);
  for (let from = 0; from < full.length; from++) {
    let min = 0;
    for (let to = from; to < full.length; to++) {
      min += full[to];
      const part = { distanceKm: to - from + 1, durationMin: min };
      if (part.distanceKm >= 3 && partVdot(part) > partVdot(best)) best = part;
    }
  }
  return best;
}

const partVdot = (p: TimedPart) => vdotFromRace(p.distanceKm, p.durationMin * 60);
export const timedVdot = (r: RunSample) => partVdot(timedPart(r));

/** Drops simulated runs, runs with missing data, future dates, GPS glitches (faster than 2:30/km) and walks (slower than 12:00/km). */
export function cleanRuns(runs: RunSample[], today: string): RunSample[] {
  return runs.filter((r) => {
    if (r.simulated) return false;
    if (!(r.distanceKm > 0) || !(r.durationMin > 0) || daysBetween(r.date, today) < 0) return false;
    const pace = paceOf(r);
    return pace >= 150 && pace <= 720;
  });
}

/** Ability a normal run hints at when it says nothing about effort: assume it was easy. */
const UNRATED_FRACTION = 0.7;

/** Rough ability from a steady run's pace and rating, or null when it can't say. */
export function steadyVdot(r: RunSample): number | null {
  if (r.durationMin < 15 || paceOf(r) > 540 || isTimedEffort(r) || isStructured(r) || (r.workoutType && STEADY_EXCLUDED.has(r.workoutType))) return null;
  const e = r.effort && Math.round(clamp(r.effort, 1, 4));
  return oxygenCost(speedOf(r)) / (e ? EFFORT_FRACTION[e] : UNRATED_FRACTION);
}

/** A recording that can't be someone running: far too few steps, or a km much faster than the rest. */
function brokenRecording(r: RunSample): boolean {
  if (r.cadence !== undefined && r.cadence < 130 && paceOf(r) < 480) return true;
  const full = (r.splits ?? []).slice(0, Math.floor(r.distanceKm)).map((s) => s.sec);
  return full.length > 0 && (Math.min(...full) < 150 || (full.length >= 3 && !isStructured(r) && Math.min(...full) < median(full) * 0.55));
}

const ODD_RATIO = 1.6;

/**
 * Runs that don't look like this person running, such as a bike ride: a broken
 * recording, or far faster than at least 3 other runs within 90 days.
 */
export function oddRuns(runs: RunSample[], today: string): Set<RunSample> {
  const clean = cleanRuns(runs, today);
  const odd = new Set(runs.filter((r) => !r.simulated && r.date <= today && r.distanceKm > 0 && r.durationMin > 0 && (paceOf(r) < 150 || brokenRecording(r))));
  const known = clean.filter((r) => !odd.has(r)).map((r) => ({ r, vdot: steadyVdot(r) }));
  for (const { r } of known) {
    const others = known.filter((o) => o.r !== r && o.vdot !== null && Math.abs(daysBetween(o.r.date, r.date)) <= 90).map((o) => o.vdot as number);
    if (others.length >= 3 && (isTimedEffort(r) ? timedVdot(r) : partVdot(r)) > median(others) * ODD_RATIO) odd.add(r);
  }
  return odd;
}

/** The runs the engine learns from. */
export function trustedRuns(runs: RunSample[], today: string): RunSample[] {
  const odd = oddRuns(runs, today);
  return cleanRuns(runs, today).filter((r) => !odd.has(r));
}

/**
 * The runner's own maximum heart rate: what they told us, or the highest beat
 * in a run that was hard enough to get near it. Easy runs alone can't tell.
 */
export function knownMaxHr(runs: RunSample[]): number | undefined {
  const told = runs.map((r) => r.runnerMaxHr).filter((h): h is number => h !== undefined);
  if (told.length) return told[told.length - 1];
  const hard = runs.some((r) => r.maxHr && (isTimedEffort(r) || (r.effort ?? 0) >= 4));
  const seen = runs.map((r) => r.maxHr ?? 0).filter((h) => h >= 120 && h <= 215);
  return hard && seen.length ? Math.max(...seen) : undefined;
}

/** Fraction of heart rate reserve, or null when HR data is missing or implausible. */
export function heartRateReserve(run: RunSample, maxHr = run.runnerMaxHr): number | null {
  if (!run.avgHr || !maxHr) return null;
  const rest = run.restHr ?? DEFAULT_REST_HR;
  if (maxHr <= rest + 40 || run.avgHr <= rest) return null;
  return clamp((run.avgHr - rest) / (maxHr - rest), 0, 1);
}

export interface VdotSample {
  date: string;
  vdot: number;
  kind: 'race' | 'heart-rate' | 'effort';
  /** Kind weight x recency weight. */
  weight: number;
}

/**
 * One VDOT estimate from one run, or null when the run says too little.
 * Races use Daniels directly. Steady runs with HR use %HRR = %VO2 reserve
 * (Swain & Leutholtz 1997): VO2max = 3.5 + (cost - 3.5) / %HRR. Without HR,
 * the 1-5 effort rating maps to a %VO2max (low weight). baseWeight is before recency.
 */
export function vdotSampleFromRun(run: RunSample, maxHr = run.runnerMaxHr): { date: string; vdot: number; kind: VdotSample['kind']; baseWeight: number } | null {
  if (run.durationMin < 3.5) return null;
  if (isTimedEffort(run)) return { date: run.date, vdot: timedVdot(run), kind: 'race', baseWeight: 4 };
  if (isStructured(run) || (run.workoutType && STEADY_EXCLUDED.has(run.workoutType))) return null;
  const cost = oxygenCost(speedOf(run));
  const hrr = heartRateReserve(run, maxHr);
  if (hrr !== null && hrr >= 0.5 && hrr <= 0.92 && run.durationMin >= 20 && run.durationMin <= 90) {
    return { date: run.date, vdot: 3.5 + (cost - 3.5) / hrr, kind: 'heart-rate', baseWeight: 1 };
  }
  if (run.effort && run.durationMin >= 15) {
    const e = Math.round(clamp(run.effort, 1, 5));
    const fraction = e === 5 ? sustainableFraction(run.durationMin) * 0.97 : EFFORT_FRACTION[e];
    return { date: run.date, vdot: cost / fraction, kind: 'effort', baseWeight: e <= 2 ? 0.3 : 0.5 };
  }
  return null;
}

export interface VdotEstimate {
  vdot: number | null;
  confidence: Confidence;
  /** Samples kept after outlier removal. */
  samples: VdotSample[];
  /** Best non-race run of 10+ min in the last 60 days, when at least 3 other runs make it believable: true VDOT is at least this. */
  floor: number | null;
}

function weightedMedian(xs: { v: number; w: number }[]): number {
  const s = [...xs].sort((a, b) => a.v - b.v);
  const total = s.reduce((t, x) => t + x.w, 0);
  let acc = 0;
  for (const x of s) {
    acc += x.w;
    if (acc >= total / 2) return x.v;
  }
  return s[s.length - 1].v;
}

/** How far above the runner's other runs a best effort may sit and still count. */
const FLOOR_RATIO = 1.25;

/**
 * VDOT from recent runs, no race needed. Timed efforts count for 120 days, other
 * runs for 60; weights halve every 28 days. Odd runs never count. Steady samples
 * further than 3 scaled MADs (at least 2 VDOT) from their median are dropped, and
 * next to a timed effort they carry at most a quarter of its weight. Needs 1 timed effort
 * with 2 more runs beside it, 3 HR runs, or 4 HR/effort runs; otherwise vdot is null.
 */
export function estimateVdot(runs: RunSample[], today: string): VdotEstimate {
  const trusted = trustedRuns(runs, today);
  const maxHr = knownMaxHr(trusted);
  const raw: VdotSample[] = [];
  for (const run of trusted) {
    const s = vdotSampleFromRun(run, maxHr);
    if (!s || !Number.isFinite(s.vdot) || s.vdot < 15 || s.vdot > 90) continue;
    const age = daysBetween(run.date, today);
    if (age > (s.kind === 'race' ? 120 : 60)) continue;
    raw.push({ date: s.date, vdot: s.vdot, kind: s.kind, weight: s.baseWeight * Math.pow(0.5, age / 28) });
  }
  if (!raw.length) return { vdot: null, confidence: 'low', samples: [], floor: null };
  const races = raw.filter((s) => s.kind === 'race');
  let steady = raw.filter((s) => s.kind !== 'race');
  let floor: number | null = null;
  if (steady.length) {
    const med = weightedMedian(steady.map((s) => ({ v: s.vdot, w: s.weight })));
    const mad = 1.4826 * weightedMedian(steady.map((s) => ({ v: Math.abs(s.vdot - med), w: 1 })));
    steady = steady.filter((s) => Math.abs(s.vdot - med) <= Math.max(3 * mad, 2));
    if (steady.length >= 3) {
      for (const run of trusted) {
        if (isTimedEffort(run) || run.durationMin < 10 || daysBetween(run.date, today) > 60) continue;
        const v = vdotFromRace(run.distanceKm, run.durationMin * 60);
        if (v >= 15 && v <= med * FLOOR_RATIO && (floor === null || v > floor)) floor = v;
      }
    }
  }
  const sum = (xs: VdotSample[]) => xs.reduce((t, s) => t + s.weight, 0);
  const share = races.length && steady.length ? Math.min(1, (sum(races) * 0.25) / sum(steady)) : 1;
  const samples = [...races, ...steady.map((s) => ({ ...s, weight: s.weight * share }))];
  const hr = steady.filter((s) => s.kind === 'heart-rate');
  if (!(races.length && samples.length >= 3) && hr.length < 3 && steady.length < 4) return { vdot: null, confidence: 'low', samples, floor };
  const mean = samples.reduce((t, s) => t + s.vdot * s.weight, 0) / sum(samples);
  const spread = hr.length ? Math.sqrt(hr.reduce((t, s) => t + (s.vdot - mean) ** 2, 0) / hr.length) / mean : 1;
  const recentRace = races.some((s) => daysBetween(s.date, today) <= 60);
  const confidence: Confidence =
    (recentRace && steady.length >= 3) || (hr.length >= 6 && spread <= 0.04) ? 'high' : races.length || hr.length >= 3 ? 'medium' : 'low';
  return { vdot: Math.max(mean, floor ?? 0), confidence, samples, floor };
}

/** Banister TRIMP for 1 h at threshold (88% HRR), so HR load is scaled to 100 per threshold hour. */
const TRIMP_THRESHOLD_HOUR = 60 * 0.88 * 0.64 * Math.exp(1.92 * 0.88);
const CR10: Record<number, number> = { 1: 2, 2: 3, 3: 5, 4: 7, 5: 9 };
const TYPE_RPE: Record<string, number> = {
  easy: 3, long: 3, runwalk: 3, showup: 2, strides: 3, longpace: 5,
  hills: 6, tempo: 6, threshold: 6, racepace: 6, intervals: 7, vo2max: 7, timetrial: 9, race: 9,
};

/**
 * Training load of one run in load points, where 1 hour at threshold is about 100
 * (the TrainingPeaks TSS scale). Uses, in order: Banister TRIMP from HR reserve
 * (male coefficients 0.64 / 1.92), Foster session-RPE (effort mapped to CR-10),
 * pace vs threshold pace when vdot is known (rTSS-style), else an RPE guessed from the workout type.
 */
export function runLoad(run: RunSample, vdot?: number | null, maxHr = run.runnerMaxHr): number {
  const minutes = Math.max(0, run.durationMin);
  const hrr = heartRateReserve(run, maxHr);
  if (hrr !== null) return (minutes * hrr * 0.64 * Math.exp(1.92 * hrr) * 100) / TRIMP_THRESHOLD_HOUR;
  if (run.effort) return (minutes * CR10[Math.round(clamp(run.effort, 1, 5))] * 100) / 420;
  if (vdot && vdot > 0 && run.distanceKm > 0) {
    const intensity = speedOf(run) / speedForOxygen(vdot * 0.88);
    return (minutes / 60) * intensity * intensity * 100;
  }
  const rpe = isTimedEffort(run) ? 9 : TYPE_RPE[run.workoutType ?? ''] ?? 4;
  return (minutes * rpe * 100) / 420;
}

export type LoadFlag = 'building-baseline' | 'ramp-fast' | 'load-spike' | 'deep-fatigue' | 'detraining';

export interface FitnessDay {
  date: string;
  /** Total load that day. */
  load: number;
  /** Fitness: 42-day exponentially weighted load. */
  ctl: number;
  /** Fatigue: 7-day exponentially weighted load. */
  atl: number;
  /** Form: yesterday's CTL minus yesterday's ATL. */
  tsb: number;
  /** ATL / CTL. Null until 28 days of data and CTL of at least 5. */
  acuteChronicRatio: number | null;
  flags: LoadFlag[];
}

export interface FitnessOptions {
  /** Used for pace-based load when a run has no HR or effort. */
  vdot?: number | null;
  /** Longest look-back in days. Default 365. */
  maxDays?: number;
  /** Starting fitness, e.g. the first profile history entry. */
  seed?: { date: string; ctl: number; atl?: number };
}

/**
 * Daily fitness (CTL, tau 42 d), fatigue (ATL, tau 7 d), form (TSB) and
 * acute:chronic ratio, from the first run (or seed) to today. Without a seed
 * both start at the mean daily load of the first 28 days. Flags: ramp-fast
 * (CTL up more than 8 in 7 days), load-spike (ratio above 1.5), deep-fatigue
 * (TSB below -30), detraining (ratio below 0.8), building-baseline (first 28 days, unseeded).
 */
export function fitnessSeries(runs: RunSample[], today: string, opts: FitnessOptions = {}): FitnessDay[] {
  const clean = trustedRuns(runs, today);
  const maxHr = knownMaxHr(clean);
  const earliest = addDays(today, -(opts.maxDays ?? 365));
  const byDate = new Map<string, number>();
  let first = today;
  for (const r of clean) {
    if (daysBetween(earliest, r.date) < 0) continue;
    byDate.set(r.date, (byDate.get(r.date) ?? 0) + runLoad(r, opts.vdot, maxHr));
    if (daysBetween(r.date, first) > 0) first = r.date;
  }
  const seed = opts.seed && daysBetween(earliest, opts.seed.date) >= 0 && daysBetween(opts.seed.date, today) >= 0 ? opts.seed : undefined;
  if (seed && daysBetween(seed.date, first) > 0) first = seed.date;
  const n = daysBetween(first, today) + 1;
  let ctl: number;
  let atl: number;
  if (seed) {
    ctl = seed.ctl;
    atl = seed.atl ?? seed.ctl;
  } else {
    let sum = 0;
    const span = Math.min(28, n);
    for (let i = 0; i < span; i++) sum += byDate.get(addDays(first, i)) ?? 0;
    ctl = atl = sum / span;
  }
  const kc = 1 - Math.exp(-1 / 42);
  const ka = 1 - Math.exp(-1 / 7);
  const out: FitnessDay[] = [];
  const ctls: number[] = [];
  for (let i = 0; i < n; i++) {
    const date = addDays(first, i);
    const load = byDate.get(date) ?? 0;
    const tsb = ctl - atl;
    ctl += (load - ctl) * kc;
    atl += (load - atl) * ka;
    ctls.push(ctl);
    const ratio = i >= 27 && ctl >= 5 ? atl / ctl : null;
    const flags: LoadFlag[] = [];
    if (i < 27 && !seed) flags.push('building-baseline');
    if (i >= 7 && ctl - ctls[i - 7] > 8) flags.push('ramp-fast');
    if (ratio !== null && ratio > 1.5) flags.push('load-spike');
    if (tsb < -30) flags.push('deep-fatigue');
    if (ratio !== null && ratio < 0.8) flags.push('detraining');
    out.push({
      date,
      load: round(load, 0.1),
      ctl: round(ctl, 0.1),
      atl: round(atl, 0.1),
      tsb: round(tsb, 0.1),
      acuteChronicRatio: ratio === null ? null : round(ratio, 0.01),
      flags,
    });
  }
  return out;
}

export interface PlacementInput {
  weeklyKm: number;
  runsPerWeek: number;
  longestRecentRunKm?: number;
  recentRace?: { distanceKm: number; timeSec: number };
  canRun30MinNonstop: boolean;
}

export interface Placement {
  mode: RunnerMode;
  experience: 'none' | 'some' | 'lots';
  reason: string;
  easyRunKm: KmRange;
  longRunKm: KmRange;
  weeklyKm: KmRange;
}

/** Below this weekly distance a runner starts as a beginner (less than one 30-min run a week). */
export const BEGINNER_MAX_WEEKLY_KM = 5;
/** Weekly distance a self-planner needs. */
export const SELF_PLANNER_MIN_WEEKLY_KM = 30;
/** Runs a week a self-planner needs: 2 quality sessions, a long run and an easy run (A2, D1). */
export const SELF_PLANNER_MIN_RUNS = 4;

const BEGINNER_RANGES = { easyRunKm: kmr(1.5, 3), longRunKm: kmr(2, 3), weeklyKm: kmr(4, 9) };

interface RangeInput {
  weeklyKm: number;
  runsPerWeek: number;
  longestKm: number;
  growth: number;
  easyPaceSlowSecPerKm: number;
}

function buildRanges({ weeklyKm, runsPerWeek, longestKm, growth, easyPaceSlowSecPerKm }: RangeInput) {
  const runs = clamp(Math.round(runsPerWeek) || 3, 1, 7);
  const weekly = kmr(weeklyKm * 0.85, weeklyKm * growth);
  const share = runs >= 4 ? 0.3 : runs === 3 ? 0.35 : runs === 2 ? 0.55 : 1;
  const b1 = longestKm > 0 ? longestKm * 1.1 : Infinity;
  const d3 = (180 * 60) / easyPaceSlowSecPerKm;
  const longMax = Math.min(weekly.max * share, b1, d3);
  const longRunKm = kmr(longMax * 0.8, longMax);
  if (runs === 1) return { easyRunKm: longRunKm, longRunKm, weeklyKm: weekly };
  const easyMax = Math.min((weekly.max - longRunKm.min) / (runs - 1), longRunKm.min, b1);
  const easyMin = Math.max((weekly.min - longRunKm.max) / (runs - 1), easyMax * 0.6);
  return { easyRunKm: kmr(Math.min(easyMin, easyMax), easyMax), longRunKm, weeklyKm: weekly };
}

/**
 * Places a runner from facts, not self-rating. Beginner: cannot run 30 min
 * nonstop, under 5 km a week or no regular runs (run/walk, run count only).
 * Self-planner: 30+ km over 4+ runs a week. Everyone else: improver. Speed
 * (a race) never promotes a runner; volume and frequency decide.
 */
export function placeRunner(input: PlacementInput): Placement {
  const weeklyKm = Math.max(0, input.weeklyKm || 0);
  const runsPerWeek = clamp(Math.round(input.runsPerWeek || 0), 0, 14);
  const longest = Math.min(Math.max(0, input.longestRecentRunKm ?? 0), weeklyKm || Infinity);
  if (!input.canRun30MinNonstop || weeklyKm < BEGINNER_MAX_WEEKLY_KM || runsPerWeek < 1) {
    const why = !input.canRun30MinNonstop
      ? 'You can’t yet run 30 minutes without stopping'
      : runsPerWeek < 1
        ? 'You aren’t running every week yet'
        : `You run under ${BEGINNER_MAX_WEEKLY_KM} km a week`;
    return {
      mode: 'beginner',
      experience: 'none',
      reason: `${why}, so we start with run/walk and a weekly run count. Consistency first.`,
      ...BEGINNER_RANGES,
    };
  }
  const vdot = input.recentRace ? vdotFromRace(input.recentRace.distanceKm, input.recentRace.timeSec) : NaN;
  const easySlow = Number.isFinite(vdot) && vdot >= 15 ? trainingPaces(vdot).easy.max : 480;
  const ranges = buildRanges({
    weeklyKm,
    runsPerWeek,
    longestKm: longest || (weeklyKm / runsPerWeek) * 1.3,
    growth: 1,
    easyPaceSlowSecPerKm: easySlow,
  });
  const selfPlanner = weeklyKm >= SELF_PLANNER_MIN_WEEKLY_KM && runsPerWeek >= SELF_PLANNER_MIN_RUNS;
  const reason = selfPlanner
    ? `You run ${round(weeklyKm)} km over ${runsPerWeek} runs a week: enough volume and frequency to build full weeks with quality sessions yourself.`
    : weeklyKm >= SELF_PLANNER_MIN_WEEKLY_KM
      ? `You run ${round(weeklyKm)} km a week but in ${runsPerWeek} runs. Spreading it over ${SELF_PLANNER_MIN_RUNS} or more runs comes first, so you start as an improver.`
      : `You run ${round(weeklyKm)} km over ${runsPerWeek} runs a week. We build your base and unlock harder sessions step by step.`;
  return { mode: selfPlanner ? 'self-planner' : 'improver', experience: selfPlanner ? 'lots' : 'some', reason, ...ranges };
}

export interface AbilityHistoryEntry {
  date: string;
  vdot: number | null;
  ctl: number;
  weeklyKm: number;
}

/** The engine's memory of the runner. One history entry per calendar week, plus the starting entry. */
export interface AbilityProfile {
  vdot: number | null;
  vdotConfidence: Confidence;
  /** Average km per week over the last 28 days; rises at most ~14% a week (B2). */
  weeklyKmBaseline: number;
  /** Longest run in the last 30 days (B1 reference), km. */
  longestRecentKm: number;
  easyPaceSecPerKm: PaceRange;
  /** Efficiency factor: metres per heartbeat on steady easy runs (speed m/min / avg HR). */
  aerobicEfficiency?: number;
  /** Steps per minute. */
  cadenceAvg?: number;
  /** Runs per week over the last 28 days. */
  runsPerWeek?: number;
  updatedAt: string;
  /** What the runner told us at sign-up. It fades out as four weeks of real runs come in. */
  stated?: { date: string; weeklyKm: number; longestKm: number };
  history: AbilityHistoryEntry[];
}

const DEFAULT_EASY_PACE: PaceRange = { min: 420, max: 540 };
const VDOT_RISE_PER_WEEK = 0.25;
const VDOT_DROP_PER_WEEK = 0.5;
const KM_GROWTH_PER_WEEK = 1.14;
const HISTORY_LIMIT = 260;
const EASY_LOAD_PER_MIN = 300 / 420;

/** Starting profile from onboarding answers. */
export function profileFromPlacement(input: PlacementInput, today: string): AbilityProfile {
  const raceVdot = input.recentRace ? vdotFromRace(input.recentRace.distanceKm, input.recentRace.timeSec) : NaN;
  const vdot = Number.isFinite(raceVdot) && raceVdot >= 15 && raceVdot <= 90 ? round(raceVdot, 0.1) : null;
  const easy = vdot ? trainingPaces(vdot).easy : DEFAULT_EASY_PACE;
  const weeklyKm = Math.max(0, input.weeklyKm || 0);
  const runs = Math.max(0, Math.round(input.runsPerWeek || 0));
  const longest = input.longestRecentRunKm ?? (runs ? Math.min(weeklyKm, (weeklyKm / runs) * 1.3) : 0);
  const ctl = round((weeklyKm * ((easy.min + easy.max) / 2 / 60) * EASY_LOAD_PER_MIN) / 7, 0.1);
  return {
    vdot,
    vdotConfidence: vdot ? 'medium' : 'low',
    weeklyKmBaseline: round(weeklyKm, 0.1),
    longestRecentKm: round(longest, 0.1),
    easyPaceSecPerKm: easy,
    runsPerWeek: runs,
    updatedAt: today,
    stated: { date: today, weeklyKm: round(weeklyKm, 0.1), longestKm: round(longest, 0.1) },
    history: [{ date: today, vdot, ctl, weeklyKm: round(weeklyKm, 0.1) }],
  };
}

/** Share of VDOT kept after a break: all for 7 days, then about 0.5% less a day, at most 16% lost (Coyle 1984). */
export function detrainingFactor(daysOff: number): number {
  return 1 - clamp((daysOff - 7) * 0.005, 0, 0.16);
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The pace of the runner's own easy runs over the last six weeks, or null with fewer than two. */
export function ownEasyPace(runs: RunSample[], today: string): PaceRange | null {
  const easy = trustedRuns(runs, today).filter(
    (r) => daysBetween(r.date, today) < 42 && steadyVdot(r) !== null && (r.effort !== undefined ? r.effort <= 2 : r.workoutType === 'easy' || r.workoutType === 'long'),
  );
  if (easy.length < 2) return null;
  const mid = median(easy.map(paceOf));
  return { min: round(mid - 15, 5), max: round(mid + 30, 5) };
}

/**
 * Recalibrates the profile from all known runs. Stable by design: changes are
 * measured against the last history entry from a previous week (the anchor), so
 * calling it many times a day gives the same answer. Weekly km may rise ~14% a
 * week and fall freely; VDOT from training may rise 0.25 and fall 0.5 a week; a
 * fresh race above the current VDOT is taken at once; a best effort sets a floor;
 * breaks over 7 days apply detraining. Odd runs, such as a bike ride, change
 * nothing, and an anchor one of them once inflated is worked out again.
 */
export function updateProfile(prev: AbilityProfile | null, runs: RunSample[], today: string): AbilityProfile {
  const odd = oddRuns(runs, today);
  const clean = cleanRuns(runs, today).filter((r) => !odd.has(r));
  const inDays = (days: number) => clean.filter((r) => daysBetween(r.date, today) < days);
  const last28 = inDays(28);
  const firstDate = clean.reduce<string | null>((a, r) => (a === null || daysBetween(r.date, a) > 0 ? r.date : a), null);
  const lastDate = clean.reduce<string | null>((a, r) => (a === null || daysBetween(a, r.date) > 0 ? r.date : a), null);
  const weeksSpan = firstDate ? clamp((daysBetween(firstDate, today) + 1) / 7, 1, 4) : 4;

  const history = prev?.history ?? [];
  const weekStart = mondayOf(today);
  const anchor = [...history].reverse().find((h) => daysBetween(h.date, weekStart) > 0) ?? history[0] ?? null;
  const weeks = anchor ? Math.max(1, daysBetween(anchor.date, today) / 7) : 0;

  const rawWeekly = last28.reduce((t, r) => t + r.distanceKm, 0) / weeksSpan;
  const stated = prev?.stated;
  const learnt = stated ? clamp(daysBetween(stated.date, today) / 28, 0, 1) : 1;
  const measured = anchor ? Math.min(rawWeekly, anchor.weeklyKm * Math.pow(KM_GROWTH_PER_WEEK, weeks) + 2 * weeks) : rawWeekly;
  const weeklyKmBaseline = round(stated ? Math.max(measured * learnt + stated.weeklyKm * (1 - learnt), Math.min(measured, stated.weeklyKm)) : measured, 0.1);

  const longest30 = inDays(31).reduce((m, r) => Math.max(m, r.distanceKm), 0);
  const longest90 = inDays(91).reduce((m, r) => Math.max(m, r.distanceKm), 0);
  const longestRecentKm = round(Math.max(longest30, stated && learnt < 1 ? stated.longestKm : 0) || longest90 * 0.5 || (prev && !clean.length ? prev.longestRecentKm : 0), 0.1);

  const est = estimateVdot(clean, today);
  let anchorVdot = anchor?.vdot ?? prev?.vdot ?? null;
  if (odd.size && anchor && anchorVdot !== null && history[0].vdot === null) {
    const honest = estimateVdot(clean, anchor.date).vdot;
    if (honest === null || anchorVdot > honest * 1.1) anchorVdot = honest;
  }
  let vdot: number | null;
  if (anchorVdot === null) {
    vdot = est.vdot;
  } else {
    const freshRace = est.samples
      .filter((s) => s.kind === 'race' && (!anchor || daysBetween(anchor.date, s.date) > 0))
      .sort((a, b) => daysBetween(b.date, a.date))
      .pop();
    if (freshRace && est.vdot !== null) {
      vdot = freshRace.vdot >= anchorVdot ? freshRace.vdot : Math.max(freshRace.vdot, anchorVdot - 1.5);
    } else if (est.vdot !== null) {
      vdot = clamp(est.vdot, anchorVdot - VDOT_DROP_PER_WEEK * weeks, anchorVdot + VDOT_RISE_PER_WEEK * weeks);
    } else {
      vdot = anchorVdot;
    }
  }
  if (vdot !== null && est.floor !== null && est.floor > vdot) vdot = est.floor;
  if (vdot !== null) {
    const daysOff = lastDate ? daysBetween(lastDate, today) : prev ? daysBetween(prev.history[0]?.date ?? prev.updatedAt, today) : 0;
    vdot = round(vdot * detrainingFactor(daysOff), 0.1);
  }
  const vdotConfidence: Confidence = est.vdot !== null ? est.confidence : vdot !== null && clean.length ? 'low' : prev?.vdotConfidence ?? 'low';

  const easyPaceSecPerKm: PaceRange = ownEasyPace(clean, today) ?? (vdot ? trainingPaces(vdot).easy : prev?.easyPaceSecPerKm ?? DEFAULT_EASY_PACE);

  const steady = last28.filter((r) => r.avgHr && steadyVdot(r) !== null && r.durationMin >= 20 && r.durationMin <= 90);
  const aerobicEfficiency = steady.length >= 2 ? median(steady.map((r) => speedOf(r) / (r.avgHr as number))) : prev?.aerobicEfficiency;
  const cadences = last28.map((r) => r.cadence).filter((c): c is number => c !== undefined && c >= 120 && c <= 230);
  const cadenceAvg = cadences.length ? median(cadences) : prev?.cadenceAvg;

  const seedEntry = history[0];
  const series = fitnessSeries(clean, today, { vdot, seed: seedEntry ? { date: seedEntry.date, ctl: seedEntry.ctl } : undefined });
  const ctl = series.length ? series[series.length - 1].ctl : 0;

  const entry: AbilityHistoryEntry = { date: today, vdot, ctl, weeklyKm: weeklyKmBaseline };
  const nextHistory = history
    .filter((h, i) => i === 0 || mondayOf(h.date) !== weekStart)
    .concat(entry)
    .slice(-HISTORY_LIMIT);

  return {
    vdot,
    vdotConfidence,
    weeklyKmBaseline,
    longestRecentKm,
    easyPaceSecPerKm,
    aerobicEfficiency: aerobicEfficiency === undefined ? undefined : round(aerobicEfficiency, 0.001),
    cadenceAvg: cadenceAvg === undefined ? undefined : Math.round(cadenceAvg),
    runsPerWeek: round(last28.length / weeksSpan, 0.1),
    updatedAt: today,
    stated,
    history: nextHistory,
  };
}

export interface RecommendedRanges {
  easyRunKm: KmRange;
  longRunKm: KmRange;
  weeklyKm: KmRange;
}

/**
 * Distance ranges for the coming week. Weekly: 85% of baseline up to +14%
 * (+10% for beginners), so two weeks stay within ~30% (B2). Long run: at most
 * 30% of the week with 4+ runs, 35% with 3 (D2), 10% over the longest run in 30 days (B1) and 3 h at
 * easy pace (D3). Easy runs share the rest and never exceed the B1 cap.
 */
export function recommendRanges(profile: AbilityProfile, mode: RunnerMode): RecommendedRanges {
  if (mode === 'beginner' && profile.weeklyKmBaseline < BEGINNER_MAX_WEEKLY_KM) {
    const cap = profile.longestRecentKm > 0 ? profile.longestRecentKm * 1.1 : 3;
    return {
      easyRunKm: kmr(Math.min(1.5, cap), Math.max(Math.min(3, cap), 1.5)),
      longRunKm: kmr(Math.min(2, cap), Math.max(Math.min(3, cap), 2)),
      weeklyKm: BEGINNER_RANGES.weeklyKm,
    };
  }
  const defaultRuns = mode === 'beginner' ? 3 : mode === 'improver' ? 4 : 5;
  return buildRanges({
    weeklyKm: profile.weeklyKmBaseline,
    runsPerWeek: profile.runsPerWeek && profile.runsPerWeek >= 1 ? profile.runsPerWeek : defaultRuns,
    longestKm: profile.longestRecentKm,
    growth: mode === 'beginner' ? 1.1 : KM_GROWTH_PER_WEEK,
    easyPaceSlowSecPerKm: profile.easyPaceSecPerKm.max,
  });
}
