/** Charts for one run, drawn on the device. The route is a plain line: no map, nothing sent anywhere. */
import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import type { RouteData } from '@/data/routes';
import { bounds, fitRoute, toPath, type CurvePoint } from '@/domain/runCharts';

import { Txt } from './kit';
import { C, R, S, shade } from './theme';

export function RouteLine({ route, height = 220, color = C.brand }: { route: RouteData; height?: number; color?: string }) {
  const [width, setWidth] = useState(0);
  const lines = width ? fitRoute(route.lines, width, height, 24) : [];
  const start = lines[0]?.[0];
  const end = lines.at(-1)?.at(-1);
  return (
    <View accessibilityLabel="The shape of your route" onLayout={(e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ height, borderRadius: R.md, backgroundColor: C.bg, overflow: 'hidden' }}>
      {width > 0 && (
        <Svg width={width} height={height}>
          {lines.slice(1).map((line, i) => {
            const from = lines[i].at(-1)!;
            return <Line key={i} x1={from[0]} y1={from[1]} x2={line[0][0]} y2={line[0][1]} stroke={C.lineDark} strokeWidth={3} strokeDasharray="2 8" strokeLinecap="round" />;
          })}
          {[{ stroke: shade(color, 0.25), strokeWidth: 9 }, { stroke: color, strokeWidth: 5 }].map((pen) =>
            lines.map((line, i) => <Path key={`${pen.strokeWidth}-${i}`} d={toPath(line)} {...pen} strokeLinecap="round" strokeLinejoin="round" fill="none" />),
          )}
          {start && <Circle cx={start[0]} cy={start[1]} r={7} fill={C.success} stroke="#fff" strokeWidth={3} />}
          {end && <Circle cx={end[0]} cy={end[1]} r={7} fill={C.ink} stroke="#fff" strokeWidth={3} />}
        </Svg>
      )}
    </View>
  );
}

/** A filled curve over distance. Pace is drawn upside down, so faster is higher. */
export function CurveChart({ points, color, minSpan, upsideDown, average, format, height = 130 }: { points: CurvePoint[]; color: string; minSpan: number; upsideDown?: boolean; average?: number; format: (n: number) => string; height?: number }) {
  const [width, setWidth] = useState(0);
  const { lo, hi } = bounds(points, minSpan);
  const from = points[0].km;
  const span = points.at(-1)!.km - from || 1;
  const x = (km: number) => ((km - from) / span) * width;
  const y = (v: number) => (upsideDown ? (v - lo) / (hi - lo) : (hi - v) / (hi - lo)) * (height - 8) + 4;
  const line = toPath(points.map((p) => [x(p.km), y(p.value)]));
  const id = `fill${color.slice(1)}`;
  return (
    <View style={{ flexDirection: 'row', gap: S.sm }}>
      <View style={{ width: 38, height, justifyContent: 'space-between' }}>
        <Txt v="tiny" color={C.muted}>{format(upsideDown ? lo : hi)}</Txt>
        <Txt v="tiny" color={C.muted}>{format(upsideDown ? hi : lo)}</Txt>
      </View>
      <View style={{ flex: 1 }}>
        <View onLayout={(e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ height }}>
          {width > 0 && (
            <Svg width={width} height={height}>
              <Defs>
                <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={color} stopOpacity={0.32} />
                  <Stop offset="1" stopColor={color} stopOpacity={0.03} />
                </LinearGradient>
              </Defs>
              <Path d={`${line}L${width} ${height}L0 ${height}Z`} fill={`url(#${id})`} />
              {average !== undefined && average > lo && average < hi && <Line x1={0} x2={width} y1={y(average)} y2={y(average)} stroke={C.muted} strokeWidth={1.5} strokeDasharray="4 5" />}
              <Path d={line} stroke={color} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" fill="none" />
            </Svg>
          )}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
          <Txt v="tiny" color={C.muted}>{from ? `${from.toFixed(1)} km` : 'Start'}</Txt>
          <Txt v="tiny" color={C.muted}>{(from + span).toFixed(1)} km</Txt>
        </View>
      </View>
    </View>
  );
}
