/**
 * Recorded routes, kept on this device only: one small entry per run, never
 * part of the app state and never sent to the cloud.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { altAt, clockOf, type TrackPoint } from '@/domain/runMath';

export interface RouteData {
  /** Simplified line as [lat, lon], in separate pieces where recording stopped. */
  lines: [number, number][][];
  /** Evenly spaced along the run: metres, seconds on the run clock, altitude when it can be trusted. */
  series: [number, number, number?][];
  /** Metres filled in with a straight line where GPS dropped out. */
  gapM: number;
}

const KEY = 'runnx/route/v1/';
const TOLERANCE_M = 3;
const MAX_SAMPLES = 400;
const M_PER_DEG = 111320;

/** Douglas-Peucker: drops points that lie within a few metres of the line. */
function simplify(points: TrackPoint[]): TrackPoint[] {
  if (points.length < 3) return points;
  const scale = Math.cos((points[0].lat * Math.PI) / 180);
  const xy = points.map((p) => [p.lon * M_PER_DEG * scale, p.lat * M_PER_DEG]);
  const keep = new Set([0, points.length - 1]);
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [dx, dy] = [xy[b][0] - xy[a][0], xy[b][1] - xy[a][1]];
    const len2 = dx * dx + dy * dy;
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = [xy[i][0] - xy[a][0], xy[i][1] - xy[a][1]];
      const k = len2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
      const d = Math.hypot(px - k * dx, py - k * dy);
      if (d > far) [far, at] = [d, i];
    }
    if (far > TOLERANCE_M) {
      keep.add(at);
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep.has(i));
}

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

export function buildRoute(track: TrackPoint[], gapM: number, withAltitude: boolean): RouteData | null {
  const total = track.at(-1)?.d ?? 0;
  if (total < 20) return null;
  const pieces: TrackPoint[][] = [];
  for (const p of track) {
    if (p.brk || !pieces.length) pieces.push([]);
    pieces.at(-1)!.push(p);
  }
  const step = Math.max(25, total / MAX_SAMPLES);
  const at = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step);
  if (total - at.at(-1)! > 1) at.push(total);
  return {
    lines: pieces.filter((p) => p.length > 1).map((p) => simplify(p).map((q): [number, number] => [round5(q.lat), round5(q.lon)])),
    series: at.map((d) => {
      const alt = withAltitude ? altAt(track, d) : undefined;
      const sec = Math.round(clockOf(track, d) / 100) / 10;
      return alt === undefined ? [Math.round(d), sec] : [Math.round(d), sec, Math.round(alt * 10) / 10];
    }),
    gapM: Math.round(gapM),
  };
}

/** False when the device has no room left. The run itself is saved either way. */
export async function saveRoute(runId: string, route: RouteData): Promise<boolean> {
  try {
    await AsyncStorage.setItem(KEY + runId, JSON.stringify(route));
    return true;
  } catch {
    return false;
  }
}

export async function loadRoute(runId: string): Promise<RouteData | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY + runId);
    return raw ? (JSON.parse(raw) as RouteData) : null;
  } catch {
    return null;
  }
}

export const deleteRoute = (runId: string) => AsyncStorage.removeItem(KEY + runId);

/** For starting over: removes every route from this device. */
export async function clearRoutes() {
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(KEY)));
}
