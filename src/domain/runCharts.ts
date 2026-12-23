/** Curves for the run page and the share picture: pace, height and the route line, as plain points. */
import type { RouteData } from '@/data/routes';

import type { FinishedRun } from './types';

export interface CurvePoint {
  /** Kilometres into the run. */
  km: number;
  value: number;
}

const SLOWEST = 1200;

/** Pace in s/km along the run, from the recorded route, or one point per km when only splits are known. */
export function paceCurve(run: FinishedRun, route: RouteData | null): CurvePoint[] {
  const series = route?.series ?? [];
  if (series.length >= 5) {
    const total = series.at(-1)![0];
    const half = Math.max(50, Math.min(150, total / 80));
    let a = 0;
    let b = 0;
    return series.map(([d]) => {
      while (series[a][0] < d - half) a++;
      while (b < series.length - 1 && series[b][0] < d + half) b++;
      const metres = series[b][0] - series[a][0];
      return { km: d / 1000, value: Math.min(SLOWEST, ((series[b][1] - series[a][1]) / metres) * 1000) };
    });
  }
  const splits = (run.splits ?? []).filter((s) => s.km >= 0.2);
  if (splits.length < 2) return [];
  return splits.map((s, i) => ({ km: i + s.km / 2, value: Math.min(SLOWEST, s.sec / s.km) }));
}

export function heightCurve(route: RouteData | null): CurvePoint[] {
  const points = (route?.series ?? []).flatMap(([d, , alt]) => (alt === undefined ? [] : [{ km: d / 1000, value: alt }]));
  return points.length >= 5 ? points : [];
}

/** Bounds with some air, never so tight that small wobbles look dramatic. */
export function bounds(points: CurvePoint[], minSpan: number): { lo: number; hi: number } {
  const values = points.map((p) => p.value);
  const [min, max] = [Math.min(...values), Math.max(...values)];
  const air = Math.max((max - min) * 0.12, (minSpan - (max - min)) / 2);
  return { lo: min - air, hi: max + air };
}

/** Fits the route into a box, north up, keeping its shape. */
export function fitRoute(lines: RouteData['lines'], width: number, height: number, pad: number): [number, number][][] {
  const all = lines.flat();
  if (all.length < 2) return [];
  const lats = all.map((p) => p[0]);
  const lons = all.map((p) => p[1]);
  const [south, north, west, east] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const squash = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const w = (east - west) * squash || 1e-9;
  const h = north - south || 1e-9;
  const scale = Math.min((width - 2 * pad) / w, (height - 2 * pad) / h);
  const left = (width - w * scale) / 2;
  const top = (height - h * scale) / 2;
  return lines.map((line) => line.map(([lat, lon]) => [left + (lon - west) * squash * scale, top + (north - lat) * scale]));
}

export const toPath = (line: [number, number][]) => line.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
