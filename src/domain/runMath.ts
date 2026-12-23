/**
 * GPS maths for the recorder: turns noisy position fixes into distance, pace,
 * splits and climb. A constant-velocity Kalman filter follows the runner, a
 * short look back (RTS smoother) takes out the zigzag, and distance only grows
 * while the runner is clearly moving.
 *
 * Every duration comes from clock timestamps, so a sleeping tab loses no time.
 */
import type { RunSplit } from './types';

export interface Fix {
  /** Epoch milliseconds. */
  t: number;
  lat: number;
  lon: number;
  /** Metres, as reported by the device. */
  acc: number | null;
  alt: number | null;
  altAcc: number | null;
}

export interface TrackPoint {
  /** Run clock in milliseconds. */
  c: number;
  /** Metres since the start. */
  d: number;
  lat: number;
  lon: number;
  alt?: number;
  /** The line restarts here: after a pause, or where the distance before it wasn't counted. */
  brk?: boolean;
}

interface Point {
  x: number;
  y: number;
}

interface Filter extends Point {
  t: number;
  vx: number;
  vy: number;
  p00: number;
  p01: number;
  p11: number;
}

/** Everything about a run in progress. Plain data, so it can be saved and picked up again. */
export interface Tracker {
  /** The clock stops while standing still. Off for structured workouts and races. */
  autoPause: boolean;
  activeMs: number;
  runningSince?: number;
  stillMs: number;
  slowSince?: number;
  stillSince?: number;
  origin?: { lat: number; lon: number };
  /** Filter states of the last few seconds, oldest first. */
  recent: Filter[];
  /** Position up to which `settled` metres are counted for good. */
  anchor?: Point;
  settled: number;
  rejected: number;
  /** Settled metres plus the ones still being smoothed. */
  dist: number;
  /** Metres bridged with a straight line where the signal dropped out. */
  gapM: number;
  tooFast: boolean;
  lastFixAt?: number;
  alt?: number;
  altSeen: number;
  altGood: number;
  altAccSum: number;
  track: TrackPoint[];
}

/** Fixes less precise than this are ignored. */
export const MAX_ACCURACY_M = 40;
/** Beyond this the signal counts as weak, though it is still used. */
export const WEAK_ACCURACY_M = 25;
const MIN_SIGMA_M = 2;
/** How sharply a runner speeds up or turns, in m²/s³. Turning at speed takes more, so it grows with speed squared. */
const AGILITY = 0.03;
const AGILITY_PER_SPEED2 = 0.04;
/** Positions settle once this many seconds have been seen after them. */
const LOOKBACK_S = 10;
/** Moving or standing is judged this many seconds back, where the speed estimate is steadier. */
const JUDGE_S = 5;
const GAP_S = 12;
const MAX_REJECTED = 5;
const SLOW_MPS = 0.6;
const MOVING_MPS = 0.9;
const STILL_AFTER_MS = 4000;
const MAX_RUN_MPS = 8.5;
const MAX_BRIDGE_MPS = 6.5;
const POINT_EVERY_MS = 3000;
const POINT_EVERY_M = 10;
const MAX_ALT_ACC_M = 12;
const M_PER_DEG = 111320;

export const newTracker = (autoPause: boolean): Tracker => ({
  autoPause,
  activeMs: 0,
  stillMs: 0,
  recent: [],
  settled: 0,
  rejected: 0,
  dist: 0,
  gapM: 0,
  tooFast: false,
  altSeen: 0,
  altGood: 0,
  altAccSum: 0,
  track: [],
});

/** Time since the start without the runner's own pauses. */
export const activeAt = (r: Tracker, t: number) => r.activeMs + (r.runningSince === undefined ? 0 : Math.max(0, t - r.runningSince));
export const movingAt = (r: Tracker, t: number) => activeAt(r, t) - r.stillMs - (r.stillSince === undefined ? 0 : Math.max(0, t - r.stillSince));
/** The clock the runner sees. Splits and steps are measured on it. */
export const clockAt = (r: Tracker, t: number) => (r.autoPause ? movingAt(r, t) : activeAt(r, t));

export function resumeTracker(r: Tracker, t: number) {
  if (r.runningSince !== undefined) return;
  r.runningSince = t;
  // Whatever moved before the start or during the pause doesn't count.
  r.anchor = r.recent.at(-1);
  r.recent = r.recent.slice(-1);
  pushPoint(r, t, true);
}

export function pauseTracker(r: Tracker, t: number) {
  if (r.runningSince === undefined) return;
  if (r.stillSince !== undefined) r.stillMs += Math.max(0, t - r.stillSince);
  r.stillSince = undefined;
  r.slowSince = undefined;
  r.activeMs = activeAt(r, t);
  r.runningSince = undefined;
  r.settled = r.dist;
  r.recent = [];
  r.anchor = undefined;
}

function toXY(r: Tracker, fix: Fix): Point {
  r.origin ??= { lat: fix.lat, lon: fix.lon };
  return {
    x: (fix.lon - r.origin.lon) * M_PER_DEG * Math.cos((r.origin.lat * Math.PI) / 180),
    y: (fix.lat - r.origin.lat) * M_PER_DEG,
  };
}

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

function pushPoint(r: Tracker, t: number, brk = false) {
  const at = r.recent.at(-1);
  if (!at || !r.origin || r.runningSince === undefined) return;
  const last = r.track.at(-1);
  const before = r.track.at(-2);
  const p: TrackPoint = {
    c: Math.max(last?.c ?? 0, Math.round(clockAt(r, t))),
    d: round(r.dist, 1),
    lat: round(r.origin.lat + at.y / M_PER_DEG, 6),
    lon: round(r.origin.lon + at.x / (M_PER_DEG * Math.cos((r.origin.lat * Math.PI) / 180)), 6),
  };
  if (r.alt !== undefined) p.alt = round(r.alt, 1);
  if (last && brk) p.brk = true;
  else if (last) {
    if (p.c - last.c < POINT_EVERY_MS && p.d - last.d < POINT_EVERY_M) return;
    // Standing still needs only its first and last point.
    if (before && !last.brk && last.d === p.d && before.d === p.d) r.track.pop();
  }
  r.track.push(p);
}

const restart = (t: number, at: Point, sigma: number, vx = 0, vy = 0): Filter => ({ t, x: at.x, y: at.y, vx, vy, p00: sigma * sigma, p01: 0, p11: 4 });

function predict(f: Filter, dt: number): Filter {
  const q = AGILITY + AGILITY_PER_SPEED2 * Math.min(40, f.vx * f.vx + f.vy * f.vy);
  return {
    ...f,
    t: f.t + dt * 1000,
    x: f.x + f.vx * dt,
    y: f.y + f.vy * dt,
    p00: f.p00 + 2 * dt * f.p01 + dt * dt * f.p11 + (q * dt ** 3) / 3,
    p01: f.p01 + dt * f.p11 + (q * dt * dt) / 2,
    p11: f.p11 + q * dt,
  };
}

/** The recent states corrected with everything seen after them (Rauch-Tung-Striebel). */
function smooth(recent: Filter[]): Filter[] {
  const out = [...recent];
  for (let i = recent.length - 2; i >= 0; i--) {
    const f = recent[i];
    const next = out[i + 1];
    const dt = (next.t - f.t) / 1000;
    const p = predict(f, dt);
    const det = p.p00 * p.p11 - p.p01 * p.p01;
    const a = f.p00 + dt * f.p01;
    const b = f.p01 + dt * f.p11;
    const c00 = (a * p.p11 - f.p01 * p.p01) / det;
    const c01 = (f.p01 * p.p00 - a * p.p01) / det;
    const c10 = (b * p.p11 - f.p11 * p.p01) / det;
    const c11 = (f.p11 * p.p00 - b * p.p01) / det;
    const [dx, dy, dvx, dvy] = [next.x - p.x, next.y - p.y, next.vx - p.vx, next.vy - p.vy];
    out[i] = { ...f, x: f.x + c00 * dx + c01 * dvx, y: f.y + c00 * dy + c01 * dvy, vx: f.vx + c10 * dx + c11 * dvx, vy: f.vy + c10 * dy + c11 * dvy };
  }
  return out;
}

const speedOf = (f: Filter) => Math.hypot(f.vx, f.vy);

/** Walks from the anchor along the states, skipping wobble while standing and speeds no runner reaches. */
function walk(from: Point | undefined, states: Filter[]): { metres: number; at: Point | undefined } {
  let metres = 0;
  let at = from;
  for (const f of states) {
    const speed = speedOf(f);
    if (speed < SLOW_MPS) continue;
    if (at && speed <= MAX_RUN_MPS) metres += Math.hypot(f.x - at.x, f.y - at.y);
    at = f;
  }
  return { metres, at };
}

/** Joins two positions after a dropout or a jump, if a runner could have covered the distance. */
function bridge(r: Tracker, fix: Fix, at: Point, sigma: number) {
  const last = r.recent.at(-1)!;
  const from = walk(r.anchor, r.recent).at ?? last;
  const dt = (fix.t - last.t) / 1000;
  const [dx, dy] = [at.x - from.x, at.y - from.y];
  const metres = Math.hypot(dx, dy);
  const still = metres / dt < SLOW_MPS;
  const counted = !still && metres / dt <= MAX_BRIDGE_MPS;
  r.recent = [restart(fix.t, at, sigma, counted ? dx / dt : 0, counted ? dy / dt : 0)];
  r.anchor = at;
  r.rejected = 0;
  if (r.runningSince === undefined) return;
  r.settled = r.dist;
  if (still) r.stillSince ??= Math.max(last.t, r.runningSince);
  else if (r.stillSince !== undefined) {
    r.stillMs += Math.max(0, last.t - r.stillSince);
    r.stillSince = undefined;
  }
  if (counted) {
    r.settled += metres;
    r.dist = r.settled;
    r.gapM += metres;
  }
  r.slowSince = undefined;
  pushPoint(r, fix.t, !still && !counted);
}

/** Notices standing still and setting off again. */
function judgeMotion(r: Tracker, f: Filter) {
  const speed = speedOf(f);
  r.tooFast = speed > MAX_RUN_MPS;
  if (speed < SLOW_MPS) {
    r.slowSince ??= Math.max(f.t, r.runningSince ?? f.t);
    if (r.stillSince === undefined && f.t - r.slowSince >= STILL_AFTER_MS) r.stillSince = r.slowSince;
  } else if (speed >= MOVING_MPS || r.stillSince === undefined) {
    if (r.stillSince !== undefined) r.stillMs += Math.max(0, f.t - r.stillSince);
    r.stillSince = undefined;
    r.slowSince = undefined;
  }
}

function readAltitude(r: Tracker, fix: Fix, dt: number) {
  r.altSeen++;
  if (fix.alt === null || fix.altAcc === null || fix.altAcc <= 0 || fix.altAcc > MAX_ALT_ACC_M) return;
  r.altGood++;
  r.altAccSum += fix.altAcc;
  r.alt = r.alt === undefined ? fix.alt : r.alt + (fix.alt - r.alt) * (1 - Math.exp(-dt / 10));
}

/** Feeds one position. Works before the start too, so the filter is already settled when the run begins. */
export function addFix(r: Tracker, fix: Fix) {
  const acc = fix.acc ?? WEAK_ACCURACY_M;
  if (acc > MAX_ACCURACY_M || !Number.isFinite(fix.lat) || !Number.isFinite(fix.lon)) return;
  const sigma = Math.max(MIN_SIGMA_M, acc / 2);
  const at = toXY(r, fix);
  const running = r.runningSince !== undefined;

  const last = r.recent.at(-1);
  if (!last) {
    r.recent = [restart(fix.t, at, sigma)];
    r.anchor = at;
    r.lastFixAt = fix.t;
    if (running) {
      readAltitude(r, fix, 1);
      pushPoint(r, fix.t, true);
    }
    return;
  }
  const dt = (fix.t - last.t) / 1000;
  if (dt <= 0) return;
  r.lastFixAt = fix.t;
  if (dt > GAP_S) return bridge(r, fix, at, sigma);

  const f = predict(last, dt);
  const ix = at.x - f.x;
  const iy = at.y - f.y;
  const s = f.p00 + sigma * sigma;
  if (Math.hypot(ix, iy) > Math.max(15, 5 * Math.sqrt(s))) {
    r.rejected++;
    if (r.rejected >= MAX_REJECTED) bridge(r, fix, at, sigma);
    return;
  }
  r.rejected = 0;
  const k0 = f.p00 / s;
  const k1 = f.p01 / s;
  r.recent.push({
    t: fix.t,
    x: f.x + k0 * ix,
    y: f.y + k0 * iy,
    vx: f.vx + k1 * ix,
    vy: f.vy + k1 * iy,
    p00: (1 - k0) * f.p00,
    p01: (1 - k0) * f.p01,
    p11: f.p11 - k1 * f.p01,
  });
  const states = smooth(r.recent);
  const done = states.filter((x) => fix.t - x.t > LOOKBACK_S * 1000).length;
  if (!running) {
    r.recent.splice(0, done);
    return;
  }
  readAltitude(r, fix, dt);
  const settled = walk(r.anchor, states.slice(0, done));
  r.settled += settled.metres;
  r.anchor = settled.at;
  r.recent.splice(0, done);
  r.dist = Math.max(r.dist, r.settled + walk(r.anchor, states.slice(done)).metres);
  judgeMotion(r, states.findLast((x) => fix.t - x.t >= JUDGE_S * 1000) ?? states[0]);
  pushPoint(r, fix.t);
}

/** Value of `want` where `by` reaches `x`, on the straight line between track points. */
function along(points: TrackPoint[], by: 'c' | 'd', want: 'c' | 'd' | 'alt', x: number): number | undefined {
  if (!points.length) return undefined;
  let lo = 0;
  let hi = points.length - 1;
  if (x <= points[0][by]) return points[0][want];
  if (x >= points[hi][by]) return points[hi][want];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid][by] < x) lo = mid;
    else hi = mid;
  }
  const a = points[lo];
  const b = points[hi];
  const va = a[want];
  const vb = b[want];
  if (va === undefined || vb === undefined) return va ?? vb;
  return b[by] === a[by] ? vb : va + ((vb - va) * (x - a[by])) / (b[by] - a[by]);
}

/** The track with the runner's position right now at the end, and the start of the clock at the front. */
export function fullTrack(r: Tracker, now: number): TrackPoint[] {
  const last = r.track.at(-1);
  if (!last) return [];
  const first = r.track[0];
  const end: TrackPoint = { ...last, c: Math.max(last.c, clockAt(r, now)), d: Math.max(last.d, r.dist), brk: undefined };
  return [...(first.c > 0 ? [{ ...first, c: 0, d: 0 }] : []), ...r.track, end];
}

export const distAt = (track: TrackPoint[], c: number) => along(track, 'c', 'd', c) ?? 0;
export const clockOf = (track: TrackPoint[], d: number) => along(track, 'd', 'c', d) ?? 0;
export const altAt = (track: TrackPoint[], d: number) => along(track, 'd', 'alt', d);

const PACE_WINDOW_MS = 20000;

/** Smoothed pace over the last 20 seconds in s/km, or null when there is nothing sensible to show. */
export function currentPace(r: Tracker, now: number): number | null {
  if (r.runningSince === undefined || r.stillSince !== undefined || r.lastFixAt === undefined || now - r.lastFixAt > 8000) return null;
  const c = clockAt(r, r.lastFixAt);
  const from = Math.max(r.track[0]?.c ?? 0, c - PACE_WINDOW_MS);
  const metres = r.dist - distAt(r.track, from);
  if (c - from < 6000 || metres < 8) return null;
  const pace = (c - from) / metres;
  return pace > 1800 ? null : pace;
}

export const averagePace = (metres: number, ms: number): number | null => (metres >= 50 && ms > 0 ? ms / metres : null);

/** One entry per km on the run clock. The last one may be short; under 50 m it is left out. */
export function splitsOf(track: TrackPoint[], withAltitude = false): RunSplit[] {
  const total = track.at(-1)?.d ?? 0;
  const out: RunSplit[] = [];
  for (let from = 0; total - from >= 50; from += 1000) {
    const to = Math.min(total, from + 1000);
    const ms = (to === total ? track.at(-1)!.c : clockOf(track, to)) - (from ? clockOf(track, from) : 0);
    const a = withAltitude ? altAt(track, from) : undefined;
    const b = withAltitude ? altAt(track, to) : undefined;
    out.push({
      km: Math.round(to - from) / 1000,
      sec: Math.round(ms / 1000),
      ...(a !== undefined && b !== undefined && { elevationM: Math.round(b - a) }),
    });
  }
  return out;
}

/** Climb and descent, only when the phone gave precise altitude for nearly the whole run. */
export function elevationOf(r: Tracker): { gain: number; loss: number } | null {
  if (r.altGood < 30 || r.altGood < r.altSeen * 0.8) return null;
  const wobble = Math.max(3, r.altAccSum / r.altGood);
  const alts = r.track.map((p) => p.alt).filter((a) => a !== undefined);
  let gain = 0;
  let loss = 0;
  let ref = alts[0];
  let dir = 0;
  for (const a of alts) {
    const step = a - ref;
    // A change of direction only counts once it is bigger than the noise.
    if (Math.sign(step) !== dir && Math.abs(step) < wobble) continue;
    dir = Math.sign(step);
    if (step > 0) gain += step;
    else loss -= step;
    ref = a;
  }
  return { gain: Math.round(gain), loss: Math.round(loss) };
}
