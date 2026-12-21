import { useEffect, useId, useMemo } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { CATALOG, expandSteps, stepSeconds } from '@/domain/catalog';
import type { PlannedWorkout } from '@/domain/types';

import { Icon, Txt } from './kit';
import { C, F, shade } from './theme';

/** Streak flame. Flickers gently; goes grey when the streak is at zero. */
export function Flame({ size = 28, lit = true, animate = true }: { size?: number; lit?: boolean; animate?: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!animate || !lit) return;
    t.value = withRepeat(withSequence(withTiming(1, { duration: 520, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 600, easing: Easing.inOut(Easing.sin) })), -1);
  }, [animate, lit, t]);
  const anim = useAnimatedStyle(() => ({
    transform: [{ translateY: size * 0.5 }, { scaleY: 1 + t.value * 0.07 }, { scaleX: 1 - t.value * 0.03 }, { rotate: `${(t.value - 0.5) * 4}deg` }, { translateY: -size * 0.5 }],
  }));
  const outer = lit ? ['#FFB800', '#FF4B00'] : ['#E5E7EB', '#9CA3AF'];
  const inner = lit ? ['#FFF3B0', '#FFC800'] : ['#F9FAFB', '#D1D5DB'];
  // Unique per instance: on web, a gradient id shared with a hidden screen renders nothing.
  const id = (lit ? 'lit' : 'off') + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Animated.View style={[{ width: size, height: size }, anim]}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Defs>
          <LinearGradient id={`fo-${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={outer[0]} />
            <Stop offset="1" stopColor={outer[1]} />
          </LinearGradient>
          <LinearGradient id={`fi-${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={inner[0]} />
            <Stop offset="1" stopColor={inner[1]} />
          </LinearGradient>
        </Defs>
        <Path d="M32 2C34 14 48 22 50 38C52 52 42 62 32 62C20 62 12 53 13 41C14 31 20 26 23 18C25 26 28 28 30 29C29 20 29 10 32 2Z" fill={`url(#fo-${id})`} />
        <Path d="M32 30C34 37 42 42 41 50C40 56 36 59 32 59C27 59 23 55 23.5 49.5C24 45 27 42 28.5 38C30 42 31 42 32 42C31 38 31 34 32 30Z" fill={`url(#fi-${id})`} />
      </Svg>
    </Animated.View>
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

/** A stable pseudo-random number in [0, 1) for confetti piece i. */
function seedOf(i: number, n: number) {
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
      <Txt v="h2" color={color} style={{ fontFamily: F.black }}>{value}</Txt>
      <Txt v="tiny" color={C.muted}>{label}</Txt>
    </View>
  );
}
