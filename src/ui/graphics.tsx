import { useIsFocused } from 'expo-router';
import { useEffect, useId, useMemo } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import { CATALOG, expandSteps, stepSeconds } from '@/domain/catalog';
import type { PlannedWorkout } from '@/domain/types';

import { Icon, Txt } from './kit';
import { C, F, TABULAR, shade } from './theme';

/** How long one loop of the flame clock takes. Every wave below runs a whole number of times per loop, so it never jumps. */
const FLAME_LOOP = 8000;
const HERO_FROM = 64;

/** Flame outlines as cubic curves in a 64x64 box: start point, then two handles and an end point per curve. */
const OUTER = [32, 2, 34, 14, 48, 22, 50, 38, 52, 52, 42, 62, 32, 62, 20, 62, 12, 53, 13, 41, 14, 31, 20, 26, 23, 18, 25, 26, 28, 28, 30, 29, 29, 20, 29, 10, 32, 2];
const INNER = [32, 30, 34, 37, 42, 42, 41, 50, 40, 56, 36, 59, 32, 59, 27, 59, 23, 55, 23.5, 49.5, 24, 45, 27, 42, 28.5, 38, 30, 42, 31, 42, 32, 42, 31, 38, 31, 34, 32, 30];

function outline(points: number[]) {
  let d = `M${points[0]} ${points[1]}`;
  for (let i = 2; i < points.length; i += 6) d += `C${points[i]} ${points[i + 1]} ${points[i + 2]} ${points[i + 3]} ${points[i + 4]} ${points[i + 5]}`;
  return d + 'Z';
}

/** The same outline resized around the middle of its base, optionally mirrored so stacked layers don't line up. */
function reshape(points: number[], sx: number, sy: number, base: number) {
  return points.map((v, i) => (i % 2 === 0 ? 32 + (v - 32) * sx : base + (v - 62) * sy));
}

const OUTER_D = outline(OUTER);
const INNER_D = outline(INNER);

/**
 * Bends an outline like fire: waves travel up it, small at the base and wide at
 * the tips, so each tongue leans, stretches and curls at its own moment.
 */
function lick(points: number[], clock: number, phase: number, sway: number, stretch: number) {
  'worklet';
  const w = clock * Math.PI * 2;
  let d = '';
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i];
    const y = points[i + 1];
    const h = Math.max(0, (62 - y) / 60);
    const lean = Math.pow(h, 1.4) * sway * (0.62 * Math.sin(w * 7 - h * 3 + phase) + 0.38 * Math.sin(w * 12 - h * 5 + phase * 2));
    const reach = h * h * stretch * (0.6 * Math.sin(w * 9 + x * 0.16 + phase) + 0.4 * Math.sin(w * 15 - x * 0.22 + phase));
    const px = Math.round((x + lean) * 100) / 100;
    const py = Math.round((y - reach) * 100) / 100;
    d += (i === 0 ? 'M' : i % 6 === 2 ? 'C' : ' ') + px + ' ' + py;
  }
  return d + 'Z';
}

function useFlameClock(running: boolean) {
  const clock = useSharedValue(0);
  useEffect(() => {
    if (!running) return;
    clock.set(0);
    clock.set(withRepeat(withTiming(1, { duration: FLAME_LOOP, easing: Easing.linear }), -1));
    return () => cancelAnimation(clock);
  }, [clock, running]);
  return clock;
}

// Unique per instance: on web, a gradient id shared with a hidden screen renders nothing.
const useSvgId = () => useId().replace(/[^a-zA-Z0-9]/g, '');

/** Streak flame. Alive when lit; grey and still when the streak is at zero. Big ones get tongues, embers and a glow. */
export function Flame({ size = 28, lit = true, animate = true }: { size?: number; lit?: boolean; animate?: boolean }) {
  if (lit && size >= HERO_FROM) return <ScreenFlame size={size} animate={animate} />;
  return <SmallFlame size={size} lit={lit} animate={animate && lit} />;
}

/** Tabs stay mounted in the background, so the big flame rests while its screen is hidden. */
function ScreenFlame({ size, animate }: { size: number; animate: boolean }) {
  const focused = useIsFocused();
  return <LiveFlame size={size} animate={animate && focused} />;
}

const TWO_STOPS = { outer: ['#FFB800', '#FF4B00'], inner: ['#FFF3B0', '#FFC800'], outerOff: ['#E5E7EB', '#9CA3AF'], innerOff: ['#F9FAFB', '#D1D5DB'] };

function SmallFlame({ size, lit, animate }: { size: number; lit: boolean; animate: boolean }) {
  const clock = useFlameClock(animate);
  const body = useAnimatedStyle(() => {
    const w = clock.value * Math.PI * 2;
    return { transform: [{ rotate: `${Math.sin(w * 7) * 3}deg` }, { scaleY: 1 + Math.sin(w * 11) * 0.05 }, { scaleX: 1 - Math.sin(w * 11) * 0.03 }] };
  });
  const core = useAnimatedStyle(() => {
    const w = clock.value * Math.PI * 2;
    return { transform: [{ rotate: `${Math.sin(w * 9 + 2) * 5}deg` }, { scaleY: 1 + Math.sin(w * 15 + 1) * 0.1 }] };
  });
  const outer = lit ? TWO_STOPS.outer : TWO_STOPS.outerOff;
  const inner = lit ? TWO_STOPS.inner : TWO_STOPS.innerOff;
  const id = useSvgId();
  return (
    <Animated.View style={[{ width: size, height: size, transformOrigin: '50% 100%' }, body]}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Defs>
          <LinearGradient id={`fo-${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={outer[0]} />
            <Stop offset="1" stopColor={outer[1]} />
          </LinearGradient>
        </Defs>
        <Path d={OUTER_D} fill={`url(#fo-${id})`} />
      </Svg>
      <Animated.View style={[{ position: 'absolute', width: size, height: size, transformOrigin: '50% 92%' }, core]}>
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <LinearGradient id={`fi-${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={inner[0]} />
              <Stop offset="1" stopColor={inner[1]} />
            </LinearGradient>
          </Defs>
          <Path d={INNER_D} fill={`url(#fi-${id})`} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Back to front. Each layer has its own shape, rhythm and colours. */
const LAYERS = [
  { points: reshape(OUTER, -1.06, 1, 62), phase: 0.4, sway: 8, stretch: 7, from: '#FF7A1A', to: '#E63200' },
  { points: reshape(OUTER, 0.94, 0.9, 61.5), phase: 2.1, sway: 7, stretch: 6, from: '#FFB000', to: '#FF5A00' },
  { points: reshape(OUTER, -0.66, 0.62, 60.5), phase: 3.9, sway: 7, stretch: 8, from: '#FFD84A', to: '#FF9A00' },
  { points: reshape(OUTER, 0.4, 0.36, 59.5), phase: 5.2, sway: 6, stretch: 8, from: '#FFFBE0', to: '#FFE066' },
];

function FlameLayer({ layer, clock, fill }: { layer: (typeof LAYERS)[number]; clock: SharedValue<number>; fill: string }) {
  const { points, phase, sway, stretch } = layer;
  const props = useAnimatedProps(() => ({ d: lick(points, clock.value, phase, sway, stretch) }));
  return <AnimatedPath d={lick(points, 0, phase, sway, stretch)} animatedProps={props} fill={fill} />;
}

const EMBER_COLORS = ['#FFB800', '#FF7A1A', '#FFD84A', '#FF5A1F'];

function Ember({ i, size, clock }: { i: number; size: number; clock: SharedValue<number> }) {
  const turns = 3 + Math.floor(seedOf(i, 11) * 3);
  const offset = seedOf(i, 12);
  const x0 = (seedOf(i, 13) - 0.5) * size * 0.5;
  const rise = size * (0.75 + seedOf(i, 14) * 0.45);
  const wander = size * (0.05 + seedOf(i, 15) * 0.07);
  const dot = Math.max(3, size * (0.022 + seedOf(i, 16) * 0.026));
  const anim = useAnimatedStyle(() => {
    const p = (clock.value * turns + offset) % 1;
    return {
      opacity: Math.min(1, p * 6) * Math.min(1, (1 - p) * 2.2),
      transform: [{ translateX: x0 * (1 - p * 0.35) + Math.sin(p * 9 + offset * 6) * wander }, { translateY: -rise * p }, { scale: 1 - p * 0.65 }],
    };
  });
  return <Animated.View style={[{ position: 'absolute', left: size / 2 - dot / 2, top: size * 0.5, width: dot, height: dot, borderRadius: dot, backgroundColor: EMBER_COLORS[i % EMBER_COLORS.length] }, anim]} />;
}

/** The big flame: four licking layers, rising embers and a breathing glow. */
export function LiveFlame({ size, animate = true, glow = 0.42 }: { size: number; animate?: boolean; glow?: number }) {
  const running = !useReducedMotion() && animate;
  const clock = useFlameClock(running);
  const id = useSvgId();
  const halo = size * 2;
  const breathe = useAnimatedStyle(() => {
    const w = clock.value * Math.PI * 2;
    const b = 0.6 * Math.sin(w * 5) + 0.4 * Math.sin(w * 13 + 1);
    return { opacity: 0.88 + b * 0.12, transform: [{ scale: 1 + b * 0.05 }] };
  });
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <Animated.View style={[{ position: 'absolute', left: (size - halo) / 2, top: size * 0.56 - halo / 2, width: halo, height: halo }, breathe]}>
        <Svg width={halo} height={halo} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id={`halo-${id}`} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FF9A1F" stopOpacity={glow} />
              <Stop offset="0.5" stopColor="#FFB84D" stopOpacity={glow * 0.4} />
              <Stop offset="1" stopColor="#FFC861" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={50} cy={50} r={50} fill={`url(#halo-${id})`} />
        </Svg>
      </Animated.View>
      <Svg width={size * 1.5} height={size * 1.5} viewBox="-16 -32 96 96" style={{ position: 'absolute', left: -size * 0.25, top: -size * 0.5 }}>
        <Defs>
          {LAYERS.map((l, i) => (
            <LinearGradient key={i} id={`l${i}-${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={l.from} />
              <Stop offset="1" stopColor={l.to} />
            </LinearGradient>
          ))}
        </Defs>
        {LAYERS.map((l, i) => (
          <FlameLayer key={i} layer={l} clock={clock} fill={`url(#l${i}-${id})`} />
        ))}
      </Svg>
      {running && Array.from({ length: size >= 120 ? 10 : 6 }, (_, i) => <Ember key={i} i={i} size={size} clock={clock} />)}
    </View>
  );
}

/** Streak protector shield. */
export function Shield({ size = 24, filled = true }: { size?: number; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path d="M32 4L54 12V30C54 45 44 56 32 60C20 56 10 45 10 30V12L32 4Z" fill={filled ? C.shield : '#E5E7EB'} />
      <Path d="M32 4L54 12V30C54 45 44 56 32 60V4Z" fill={filled ? shade(C.shield, 0.15) : '#D1D5DB'} />
      <Path d="M23 32L29.5 38.5L42 25" stroke="#fff" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={filled ? 1 : 0.6} />
    </Svg>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Animated progress ring (level, week). */
export function Ring({ size = 120, stroke = 12, value, color = C.xp, track = C.line, children }: { size?: number; stroke?: number; value: number; color?: string; track?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(150, withTiming(Math.max(0, Math.min(1, value)), { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [value, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${circ} ${circ}`} animatedProps={props} />
      </Svg>
      {children}
    </View>
  );
}

/**
 * Runna-style workout shape: each step is a bar, width by time, height by intensity.
 */
export function WorkoutChart({ workout, height = 54, activeIndex, dark }: { workout: PlannedWorkout; height?: number; activeIndex?: number; dark?: boolean }) {
  const steps = useMemo(() => expandSteps(workout.steps), [workout.steps]);
  const total = steps.reduce((s, st) => s + stepSeconds(st), 0);
  const color = CATALOG[workout.type].color;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: 2 }}>
      {steps.map((st, i) => {
        const h = (0.28 + (st.intensity - 1) * 0.18) * height;
        const done = activeIndex !== undefined && i < activeIndex;
        const active = activeIndex === i;
        const quiet = st.kind !== 'run' && workout.steps.length > 1;
        const base = quiet ? (dark ? '#4B4870' : '#CBD5E1') : color;
        return (
          <View
            key={i}
            style={{
              flex: stepSeconds(st) / total,
              minWidth: 3,
              height: h,
              borderRadius: 4,
              backgroundColor: active ? '#fff' : base,
              opacity: activeIndex === undefined || active ? 1 : done ? 0.35 : 0.75,
            }}
          />
        );
      })}
    </View>
  );
}

const CONFETTI_COLORS = ['#FF6B2C', '#FFC800', '#22C55E', '#1CB0F6', '#6C5CE7', '#FF4B91'];

/** A stable pseudo-random number in [0, 1) for particle i. */
export function seedOf(i: number, n: number) {
  const x = Math.sin(i * 999 + n * 77) * 10000;
  return x - Math.floor(x);
}

function Piece({ i, width, height }: { i: number; width: number; height: number }) {
  const seed = (n: number) => seedOf(i, n);
  const y = useSharedValue(-40);
  const rot = useSharedValue(0);
  useEffect(() => {
    const delay = seedOf(i, 1) * 400;
    y.set(withDelay(delay, withTiming(height + 40, { duration: 1600 + seedOf(i, 2) * 1200, easing: Easing.in(Easing.quad) })));
    rot.set(withDelay(delay, withTiming(360 * (seedOf(i, 3) > 0.5 ? 2 : -2), { duration: 2400 })));
  }, [height, i, rot, y]);
  const x0 = seed(4) * width;
  const drift = (seed(5) - 0.5) * 120;
  const anim = useAnimatedStyle(() => ({
    transform: [{ translateX: x0 + drift * (y.value / height) }, { translateY: y.value }, { rotate: `${rot.value}deg` }],
  }));
  const w = 7 + seed(6) * 6;
  return <Animated.View style={[{ position: 'absolute', width: w, height: w * (seed(7) > 0.5 ? 1.8 : 1), borderRadius: seed(8) > 0.7 ? w : 2, backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length] }, anim]} />;
}

export function Confetti({ count = 46 }: { count?: number }) {
  const { width, height } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      {Array.from({ length: count }, (_, i) => (
        <Piece key={i} i={i} width={width} height={height} />
      ))}
    </View>
  );
}

/** A circular badge that pops in with a spring, for checkmarks and unlocks. */
export function PopBadge({ icon, color, size = 96, delay = 0 }: { icon: string; color: string; size?: number; delay?: number }) {
  const s = useSharedValue(0);
  useEffect(() => {
    s.value = withDelay(delay, withSpring(1, { damping: 9, stiffness: 160 }));
  }, [delay, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }, { rotate: `${(1 - s.value) * -30}deg` }] }));
  return (
    <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 6, borderBottomColor: shade(color, 0.2) }, anim]}>
      <Icon name={icon} size={size * 0.5} color="#fff" />
    </Animated.View>
  );
}

/** Rounded workout-type glyph. */
export function TypeBadge({ type, size = 44 }: { type: PlannedWorkout['type']; size?: number }) {
  const m = CATALOG[type];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: m.color, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: shade(m.color, 0.2) }}>
      <Icon name={m.icon} size={size * 0.5} color="#fff" />
    </View>
  );
}

export function Stat({ value, label, color = C.ink }: { value: string; label: string; color?: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Txt v="h2" color={color} style={{ ...TABULAR, fontFamily: F.black }}>{value}</Txt>
      <Txt v="tiny" color={C.muted}>{label}</Txt>
    </View>
  );
}
