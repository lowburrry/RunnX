/**
 * Full-screen celebrations: quest XP, level-ups and a streak protector stepping in.
 * Each scene is drawn from one clock (in ms), so a tap can fast-forward it and
 * reduced motion can open straight on the last frame.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { MAX_PROTECTORS, PROTECTOR_EVERY, levelFor } from '@/domain/habitEngine';
import { useStore } from '@/state/store';

import { LiveFlame, Shield, seedOf } from './graphics';
import { Button, Icon, Txt, tap } from './kit';
import { C, F, R, S, shade } from './theme';

const GOLD = '#FFC800';

export interface QuestCelebrationProps {
  title: string;
  xp: number;
  levelBefore: number;
  levelAfter: number;
  onDone: () => void;
}

export interface ProtectorCelebrationProps {
  streak: number;
  protectorsLeft: number;
  onDone: () => void;
}

/** How far t is through a..b, from 0 to 1. */
export function span(t: number, a: number, b: number) {
  'worklet';
  return Math.max(0, Math.min(1, (t - a) / (b - a)));
}

export function easeOut(p: number) {
  'worklet';
  return 1 - Math.pow(1 - p, 3);
}

/** Overshoots, then settles on 1. */
export function backOut(p: number, over = 1.9) {
  'worklet';
  return 1 + (over + 1) * Math.pow(p - 1, 3) + over * Math.pow(p - 1, 2);
}

/** Up and back down once, for pulses. */
export function hump(p: number) {
  'worklet';
  return Math.sin(p * Math.PI);
}

export type Clock = SharedValue<number>;

export function useTimeline(duration: number) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  const [done, setDone] = useState(reduced);
  useEffect(() => {
    if (reduced) {
      t.set(duration);
      return;
    }
    t.set(
      withTiming(duration, { duration, easing: Easing.linear }, (finished) => {
        if (finished) scheduleOnRN(setDone, true);
      }),
    );
    return () => cancelAnimation(t);
  }, [duration, reduced, t]);
  const skip = () => {
    setDone(true);
    t.set(withTiming(duration, { duration: 180 }));
  };
  return { t, duration, done, skip };
}

export type Timeline = ReturnType<typeof useTimeline>;

/** A haptic at one moment of the scene. */
export function useHaptic(t: Clock, at: number, kind: Parameters<typeof tap>[0]) {
  useAnimatedReaction(
    () => t.value >= at,
    (now, before) => {
      if (now && before === false) scheduleOnRN(tap, kind);
    },
  );
}

/** Flips a state on at one moment of the scene. */
export function useCue(t: Clock, at: number, set: (on: boolean) => void) {
  useAnimatedReaction(
    () => t.value >= at,
    (now, before) => {
      if (now && !before) scheduleOnRN(set, true);
    },
  );
}

/** Screen for one scene: a tap anywhere fast-forwards it, then the button moves on. */
export function Scene({ timeline, children, button, color = C.success, onNext, bg = '#fff', backdrop }: { timeline: Timeline; children: ReactNode; button: string; color?: string; onNext: () => void; bg?: string; backdrop?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { t, duration, done, skip } = timeline;
  const foot = useAnimatedStyle(() => {
    const p = easeOut(span(t.value, duration - 350, duration));
    return { opacity: p, transform: [{ translateY: (1 - p) * 16 }] };
  });
  return (
    <View style={{ flex: 1, backgroundColor: bg, overflow: 'hidden' }}>
      {!done && <Pressable accessibilityRole="button" accessibilityLabel="Skip animation" onPress={skip} style={[StyleSheet.absoluteFill, { zIndex: 1, outlineColor: 'transparent' }]} />}
      {backdrop}
      <View style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: S.xl, paddingTop: insets.top + S.xl, paddingBottom: insets.bottom + S.xl }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
        <Animated.View style={foot}>
          <Button title={button} color={color} onPress={onNext} />
        </Animated.View>
      </View>
    </View>
  );
}

/** Fades and lifts content in at one moment of the scene. */
export function Appear({ t, at, children, style }: { t: Clock; at: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const anim = useAnimatedStyle(() => {
    const p = easeOut(span(t.value, at, at + 380));
    return { opacity: p, transform: [{ translateY: (1 - p) * 14 }] };
  });
  return <Animated.View style={[anim, style]}>{children}</Animated.View>;
}

/** A ring that races outwards and thins away. */
export function ShockRing({ t, at, size, color, duration = 650 }: { t: Clock; at: number; size: number; color: string; duration?: number }) {
  const anim = useAnimatedStyle(() => {
    const p = span(t.value, at, at + duration);
    return { opacity: p > 0 && p < 1 ? (1 - p) * 0.8 : 0, transform: [{ scale: 0.25 + easeOut(p) * 0.75 }] };
  });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: Math.max(4, size * 0.035), borderColor: color }, anim]} />;
}

function Spark({ i, count, t, at, radius, color, size, star }: { i: number; count: number; t: Clock; at: number; radius: number; color: string; size: number; star?: boolean }) {
  const angle = ((i + seedOf(i, 21) * 0.7) / count) * Math.PI * 2;
  const reach = radius * (0.6 + seedOf(i, 22) * 0.4);
  const life = 650 + seedOf(i, 23) * 450;
  const dot = size * (0.6 + seedOf(i, 24) * 0.7);
  const spin = (seedOf(i, 25) - 0.5) * 360;
  const anim = useAnimatedStyle(() => {
    const p = span(t.value, at, at + life);
    const out = easeOut(p) * reach;
    return {
      opacity: p > 0 && p < 1 ? Math.min(1, (1 - p) * 2.5) : 0,
      transform: [{ translateX: Math.cos(angle) * out }, { translateY: Math.sin(angle) * out + p * p * radius * 0.25 }, { rotate: `${p * spin}deg` }, { scale: 1 - p * 0.6 }],
    };
  });
  if (star) {
    return (
      <Animated.View pointerEvents="none" style={[{ position: 'absolute' }, anim]}>
        <Icon name="star" size={dot * 1.6} color={color} />
      </Animated.View>
    );
  }
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: dot, height: dot, borderRadius: dot, backgroundColor: color }, anim]} />;
}

/** Particles thrown out from the middle of the parent. */
export function SparkBurst({ t, at, count = 12, radius, colors, size = 9, stars }: { t: Clock; at: number; count?: number; radius: number; colors: string[]; size?: number; stars?: boolean }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Spark key={i} i={i} count={count} t={t} at={at} radius={radius} color={colors[i % colors.length]} size={size} star={stars && i % 2 === 0} />
      ))}
    </>
  );
}

/** The round mark that opens a celebration, landing with a ring and sparks. */
export function Medal({ t, icon, color, size = 116 }: { t: Clock; icon: string; color: string; size?: number }) {
  const disc = useAnimatedStyle(() => {
    const p = span(t.value, 0, 480);
    return { transform: [{ scale: p === 0 ? 0 : backOut(p, 2.2) }, { rotate: `${(1 - easeOut(p)) * -50}deg` }] };
  });
  const glyph = useAnimatedStyle(() => ({ transform: [{ scale: backOut(span(t.value, 180, 620), 3) }] }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <ShockRing t={t} at={190} size={size * 2.1} color={color} />
      <SparkBurst t={t} at={200} count={12} radius={size * 1.15} colors={[color, GOLD, C.flame]} />
      <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 6, borderBottomColor: shade(color, 0.2) }, disc]}>
        <Animated.View style={glyph}>
          <Icon name={icon} size={size * 0.52} color="#fff" />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** A number that counts up with the clock. */
function ClockCount({ t, to, from, until, style, prefix = '' }: { t: Clock; to: number; from: number; until: number; style?: StyleProp<TextStyle>; prefix?: string }) {
  const [n, setN] = useState(0);
  useAnimatedReaction(
    () => Math.round(to * easeOut(span(t.value, from, until))),
    (now, before) => {
      if (now !== before) scheduleOnRN(setN, now);
    },
  );
  return <Text style={style}>{prefix}{n}</Text>;
}

const BURST_H = 196;
const NUM_Y = 44;
const BAR_Y = 134;
const BAR_H = 24;
const CHIP = 46;
const RELEASE = 780;
const FLIGHT = 620;
const STAGGER = 55;
const orbCount = (xp: number) => (xp <= 0 ? 0 : Math.max(6, Math.min(14, xp)));

/** When an XP burst that starts at 0 has settled. */
export const xpBurstLength = (xp: number) => (xp > 0 ? RELEASE + FLIGHT + (orbCount(xp) - 1) * STAGGER + 250 : 900);

function Orb({ i, t, release, width, start, end, barX, barW, fillFrom, fillTo }: { i: number; t: Clock; release: number; width: number; start: number; end: number; barX: number; barW: number; fillFrom: number; fillTo: number }) {
  const leave = release + i * STAGGER;
  const angle = seedOf(i, 31) * Math.PI * 2;
  const pop = 34 + seedOf(i, 32) * 46;
  const size = 18 + seedOf(i, 33) * 9;
  const land = span(leave + FLIGHT, fillFrom, fillTo);
  const x1 = barX + barW * (start + (end - start) * land);
  const x0 = width / 2;
  const anim = useAnimatedStyle(() => {
    const p = span(t.value, leave, leave + FLIGHT);
    const burst = easeOut(Math.min(1, p / 0.45));
    const home = Math.pow(span(p, 0.3, 1), 2.2);
    const hx = x0 + Math.cos(angle) * pop * 1.5 * burst;
    const hy = NUM_Y + Math.sin(angle) * pop * 0.75 * burst;
    return {
      opacity: p > 0 && p < 1 ? 1 : 0,
      transform: [{ translateX: hx + (x1 - hx) * home - size / 2 }, { translateY: hy + (BAR_Y + BAR_H / 2 - hy) * home - size / 2 }, { scale: Math.min(1, p * 5) * (1 - home * 0.35) }, { rotate: `${p * 220}deg` }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0 }, anim]}>
      <Icon name="star" size={size} color={i % 3 === 0 ? C.xp : GOLD} />
    </Animated.View>
  );
}

/** XP counts up, bursts into stars, and the stars fill the level bar. `total` is the runner's XP afterwards. */
export function XpBurst({ t, at, xp, total }: { t: Clock; at: number; xp: number; total: number }) {
  const { width: screen } = useWindowDimensions();
  const width = Math.min(screen, 560) - S.xl * 2;
  const before = levelFor(Math.max(0, total - xp));
  const after = levelFor(total);
  const levelled = after.level > before.level;
  const start = before.into / before.span;
  const end = levelled ? 1 : after.into / after.span;
  const orbs = orbCount(xp);
  const release = at + RELEASE;
  const fillFrom = release + FLIGHT;
  const fillTo = fillFrom + Math.max(1, orbs - 1) * STAGGER + 120;
  const barX = CHIP - 6;
  const barW = width - barX * 2;

  const number = useAnimatedStyle(() => {
    const p = span(t.value, at, at + 380);
    return { opacity: Math.min(1, p * 3), transform: [{ scale: 0.4 + 0.6 * backOut(p) + 0.14 * hump(span(t.value, release - 60, release + 220)) }] };
  });
  const bar = useAnimatedStyle(() => {
    const p = span(t.value, fillFrom, fillTo);
    const beat = Math.sin(p * Math.PI * orbs);
    return { opacity: easeOut(span(t.value, at + 150, at + 450)), transform: [{ scaleY: 1 + (p > 0 && p < 1 ? beat * beat * 0.14 : 0) }] };
  });
  const fill = useAnimatedStyle(() => ({ transform: [{ translateX: (start + (end - start) * span(t.value, fillFrom, fillTo) - 1) * barW }] }));
  const shine = useAnimatedStyle(() => ({ opacity: 0.85 * hump(span(t.value, fillFrom, fillTo + 250)) }));
  const chips = useAnimatedStyle(() => ({ opacity: easeOut(span(t.value, at + 150, at + 450)) }));
  const next = useAnimatedStyle(() => ({ transform: [{ scale: 1 + (levelled ? 0.45 : 0) * hump(span(t.value, fillTo - 40, fillTo + 380)) }] }));
  const lit = useAnimatedStyle(() => ({ opacity: levelled ? span(t.value, fillTo - 40, fillTo + 80) : 0 }));
  useHaptic(t, release, 'light');
  useHaptic(t, fillTo, 'medium');

  return (
    <View style={{ width, height: BURST_H }}>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: NUM_Y * 2, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8 }, number]}>
        <ClockCount t={t} to={xp} from={at + 60} until={release - 60} prefix="+" style={{ fontFamily: F.black, fontSize: 64, lineHeight: 84, color: C.xp, fontVariant: ['tabular-nums'] }} />
        <Txt v="h1" color={C.xp}>XP</Txt>
      </Animated.View>

      <Animated.View style={[{ position: 'absolute', left: barX, top: BAR_Y, width: barW, height: BAR_H, borderRadius: BAR_H / 2, backgroundColor: C.line, overflow: 'hidden' }, bar]}>
        <Animated.View style={[{ width: barW, height: BAR_H, borderRadius: BAR_H / 2, backgroundColor: C.xp }, fill]}>
          <View style={{ position: 'absolute', top: 5, left: 12, right: 12, height: 5, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' }} />
          <Animated.View style={[{ position: 'absolute', right: 0, width: 30, height: BAR_H, borderRadius: BAR_H / 2, backgroundColor: '#C9C1FF' }, shine]} />
        </Animated.View>
      </Animated.View>

      <Animated.View style={[{ position: 'absolute', left: 0, top: BAR_Y + BAR_H / 2 - CHIP / 2 }, chips]}>
        <LevelChip level={before.level} on />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', right: 0, top: BAR_Y + BAR_H / 2 - CHIP / 2 }, chips]}>
        <Animated.View style={next}>
          <LevelChip level={before.level + 1} />
          <Animated.View style={[StyleSheet.absoluteFill, lit]}>
            <LevelChip level={before.level + 1} on gold />
          </Animated.View>
        </Animated.View>
      </Animated.View>

      <Appear t={t} at={xp > 0 ? fillTo : at + 400} style={{ position: 'absolute', left: 0, right: 0, top: BAR_Y + BAR_H + 20 }}>
        <Txt v="h3" center color={levelled ? C.xp : C.inkSoft}>{levelled ? `You reached level ${after.level}!` : `${after.span - after.into} XP to level ${after.level + 1}`}</Txt>
      </Appear>

      {Array.from({ length: orbs }, (_, i) => (
        <Orb key={i} i={i} t={t} release={release} width={width} start={start} end={end} barX={barX} barW={barW} fillFrom={fillFrom} fillTo={fillTo} />
      ))}
    </View>
  );
}

function LevelChip({ level, on, gold }: { level: number; on?: boolean; gold?: boolean }) {
  const color = gold ? GOLD : on ? C.xp : '#fff';
  return (
    <View style={{ width: CHIP, height: CHIP, borderRadius: CHIP / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: color, borderWidth: 3, borderColor: on ? '#fff' : C.line }}>
      <Txt v="h3" color={gold ? '#7A4B00' : on ? '#fff' : C.muted} style={{ fontFamily: F.black }}>{level}</Txt>
    </View>
  );
}

const LEVEL_MS = 2900;
const BURST_AT = 950;
const BADGE = 176;
const RAYS = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2;
  const half = Math.PI / 24;
  const at = (angle: number) => `${(50 + Math.cos(angle) * 50).toFixed(2)} ${(50 + Math.sin(angle) * 50).toFixed(2)}`;
  return `M50 50L${at(a - half)}L${at(a + half)}Z`;
}).join('');
const HEXAGON = 'M50 9L85.5 29.5V70.5L50 91L14.5 70.5V29.5Z';

/** Level-up: the old badge strains, bursts, and spins round to the new number. */
export function LevelUpScene({ from, to, button = 'Continue', onNext }: { from: number; to: number; button?: string; onNext: () => void }) {
  const timeline = useTimeline(LEVEL_MS);
  const { t } = timeline;
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const cover = Math.hypot(width, height) * 1.15;
  const raySize = Math.min(Math.max(width, 420), 640) * 1.25;
  const turn = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    turn.set(withRepeat(withTiming(1, { duration: 24000, easing: Easing.linear }), -1));
    return () => cancelAnimation(turn);
  }, [reduced, turn]);
  useHaptic(t, 480, 'light');
  useHaptic(t, BURST_AT, 'success');

  const wipe = useAnimatedStyle(() => {
    const p = span(t.value, BURST_AT, BURST_AT + 520);
    return { opacity: p > 0 ? 1 : 0, transform: [{ scale: easeOut(p) }] };
  });
  const rays = useAnimatedStyle(() => {
    const p = easeOut(span(t.value, BURST_AT + 80, BURST_AT + 900));
    return { opacity: p, transform: [{ rotate: `${turn.value * 360}deg` }, { scale: 0.3 + p * 0.7 }] };
  });
  const flash = useAnimatedStyle(() => ({ opacity: t.value < BURST_AT ? 0 : 0.95 * (1 - span(t.value, BURST_AT, BURST_AT + 380)) }));
  const badge = useAnimatedStyle(() => {
    const strain = span(t.value, 420, BURST_AT);
    const kick = span(t.value, BURST_AT, BURST_AT + 700);
    const shake = strain < 1 ? Math.sin(t.value * 0.085) * strain * strain * 9 : 0;
    const pop = kick > 0 ? 1.45 - 0.45 * backOut(kick, 1.6) : 1 - strain * 0.14;
    return { transform: [{ translateX: shake }, { rotate: `${shake * 0.5}deg` }, { scale: backOut(span(t.value, 0, 380)) * pop }] };
  });
  // One and a half turns, slowing down, drawn as a squash so it looks the same on every platform.
  const coin = useAnimatedStyle(() => {
    const c = Math.cos(easeOut(span(t.value, BURST_AT, BURST_AT + 1050)) * Math.PI * 3);
    return { transform: [{ scaleX: Math.max(0.04, Math.abs(c)) }] };
  });
  const oldFace = useAnimatedStyle(() => ({ opacity: Math.cos(easeOut(span(t.value, BURST_AT, BURST_AT + 1050)) * Math.PI * 3) >= 0 ? 1 : 0 }));
  const newFace = useAnimatedStyle(() => ({ opacity: Math.cos(easeOut(span(t.value, BURST_AT, BURST_AT + 1050)) * Math.PI * 3) < 0 ? 1 : 0 }));
  const words = useAnimatedStyle(() => {
    const p = span(t.value, BURST_AT + 600, BURST_AT + 1050);
    return { opacity: Math.min(1, p * 2), transform: [{ scale: 0.6 + 0.4 * backOut(p) }] };
  });

  return (
    <Scene timeline={timeline} button={button} color={C.success} onNext={onNext}>
      <View style={{ width: BADGE, height: BADGE, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: cover * 2, height: cover * 2, borderRadius: cover, backgroundColor: '#4B3BC9' }, wipe]} />
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: raySize, height: raySize }, rays]}>
          <Rays size={raySize} />
        </Animated.View>
        <ShockRing t={t} at={BURST_AT} size={BADGE * 2.6} color="#fff" />
        <ShockRing t={t} at={BURST_AT + 140} size={BADGE * 2} color={GOLD} />
        <SparkBurst t={t} at={BURST_AT} count={20} radius={BADGE * 1.15} colors={[GOLD, '#fff', '#FF8A3D', '#B9AEFF']} size={13} stars />
        <Animated.View style={[{ width: BADGE, height: BADGE }, badge]}>
          <Animated.View style={[{ width: BADGE, height: BADGE }, coin]}>
            <Animated.View style={[StyleSheet.absoluteFill, oldFace]}><LevelBadge level={from} dull /></Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, newFace]}><LevelBadge level={to} /></Animated.View>
          </Animated.View>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: BADGE * 1.7, height: BADGE * 1.7, borderRadius: BADGE, backgroundColor: '#fff' }, flash]} />
      </View>
      <Animated.View style={[{ marginTop: S.xxl + S.md }, words]}>
        <Txt v="label" center color={GOLD} style={{ fontSize: 16, lineHeight: 20 }}>Level up</Txt>
        <Txt v="display" center color="#fff" style={{ fontSize: 48, lineHeight: 56 }}>Level {to}</Txt>
      </Animated.View>
      <Appear t={t} at={BURST_AT + 950}>
        <Txt v="body" center color="#DAD5FF">Earned by showing up, not by going further.</Txt>
      </Appear>
    </Scene>
  );
}

function Rays({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id="level-rays" cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
          <Stop offset="0.15" stopColor="#FFE58A" stopOpacity={0.6} />
          <Stop offset="1" stopColor="#A99CFF" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Path d={RAYS} fill="url(#level-rays)" />
    </Svg>
  );
}

function LevelBadge({ level, dull }: { level: number; dull?: boolean }) {
  const id = dull ? 'badge-old' : 'badge-new';
  const rim = dull ? '#B8B0F5' : GOLD;
  return (
    <View style={{ width: BADGE, height: BADGE, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={BADGE} height={BADGE} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={dull ? '#9C92EE' : '#9A8CFF'} />
            <Stop offset="1" stopColor={dull ? '#7B70DD' : '#5B49E0'} />
          </LinearGradient>
        </Defs>
        <Path d={HEXAGON} transform="translate(0 4)" fill={shade(rim, 0.28)} stroke={shade(rim, 0.28)} strokeWidth={12} strokeLinejoin="round" />
        <Path d={HEXAGON} fill={rim} stroke={rim} strokeWidth={12} strokeLinejoin="round" />
        <Path d={HEXAGON} transform="translate(8 8) scale(0.84)" fill={`url(#${id})`} stroke={`url(#${id})`} strokeWidth={9} strokeLinejoin="round" />
        <Path d="M24 36L50 21" stroke="#fff" strokeOpacity={0.45} strokeWidth={5} strokeLinecap="round" />
      </Svg>
      <Text style={{ fontFamily: F.black, fontSize: level > 99 ? 54 : 74, lineHeight: 88, color: '#fff' }}>{level}</Text>
    </View>
  );
}

const QUEST_XP_AT = 700;

function QuestScene({ title, xp, levelsUp, onNext }: { title: string; xp: number; levelsUp: boolean; onNext: () => void }) {
  const { state } = useStore();
  const timeline = useTimeline(QUEST_XP_AT + xpBurstLength(xp) + 300);
  const { t } = timeline;
  useHaptic(t, 190, 'success');
  return (
    <Scene timeline={timeline} button={levelsUp ? 'Continue' : 'Nice'} onNext={onNext}>
      <Medal t={t} icon="trophy" color={C.flame} />
      <Appear t={t} at={280} style={{ marginTop: S.xl, marginBottom: S.xl }}>
        <Txt v="label" center color={C.flame}>Quest complete</Txt>
        <Txt v="h1" center style={{ marginTop: 4 }}>{title}</Txt>
      </Appear>
      <XpBurst t={t} at={QUEST_XP_AT} xp={xp} total={state.runner.xp} />
    </Scene>
  );
}

export function QuestCelebration({ title, xp, levelBefore, levelAfter, onDone }: QuestCelebrationProps) {
  const [levelling, setLevelling] = useState(false);
  const levelsUp = levelAfter > levelBefore;
  const next = () => (levelsUp && !levelling ? setLevelling(true) : onDone());
  return (
    <Modal visible animationType="fade" onRequestClose={next}>
      {levelling ? <LevelUpScene from={levelBefore} to={levelAfter} onNext={onDone} /> : <QuestScene title={title} xp={xp} levelsUp={levelsUp} onNext={next} />}
    </Modal>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const STAGE = 300;
const GUARD = 148;
const GUARD_X = (STAGE - GUARD) / 2;
const GUARD_Y = 128;
const HIT = 1250;
const SHATTER = 2100;
const PROTECTOR_MS = 3900;

/** Where the hit lands on the shield, the crack joints around it, and the rim they run to (64x64 box). */
const IMPACT = [41, 22];
const JOINTS = [[37, 13], [48, 17], [48, 27], [43, 35], [36, 41], [27, 36], [25, 27], [27, 16]];
const RIM = [[32, 4], [54, 12], [54, 30], [48, 47], [32, 60], [16, 47], [10, 30], [10, 12]];
const near = (i: number) => JOINTS[i % 8];
const rim = (i: number) => RIM[i % 8];
const SHARDS = [
  ...[0, 2, 4, 6].map((i) => [IMPACT, near(i), near(i + 1), near(i + 2)]),
  ...RIM.map((_, i) => [near(i), rim(i), rim(i + 1), near(i + 1)]),
];
const line = (...points: number[][]) => points.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join('');
const CRACKS_NEAR = JOINTS.map((j) => line(IMPACT, j)).join('');
const CRACKS_FAR = JOINTS.map((j, i) => line(j, rim(i))).join('') + line(near(4), near(5), near(6)) + line(near(7), near(0), near(1));

function Shard({ i, t }: { i: number; t: Clock }) {
  const points = SHARDS[i];
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  const angle = Math.atan2(cy - 32, cx - 32) + (seedOf(i, 41) - 0.5) * 0.5;
  const reach = 110 + seedOf(i, 42) * 110;
  const spin = (seedOf(i, 43) - 0.5) * 520;
  const life = 850 + seedOf(i, 44) * 350;
  const color = cx < 32 ? C.shield : shade(C.shield, 0.15);
  const anim = useAnimatedStyle(() => {
    const p = span(t.value, SHATTER, SHATTER + life);
    const out = easeOut(p) * reach;
    return {
      opacity: p > 0 && p < 1 ? Math.min(1, (1 - p) * 2.4) : 0,
      transform: [{ translateX: Math.cos(angle) * out }, { translateY: Math.sin(angle) * out + p * p * 170 }, { rotate: `${p * spin}deg` }, { scale: 1 - p * 0.35 }],
    };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: `${(cx / 64) * 100}% ${(cy / 64) * 100}%` }, anim]}>
      <Svg width={GUARD} height={GUARD} viewBox="0 0 64 64">
        <Path d={line(...points) + 'Z'} fill={color} stroke="#A8E3FF" strokeWidth={0.8} strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
}

function CometDot({ i, t }: { i: number; t: Clock }) {
  const size = 36 - i * 4;
  const anim = useAnimatedStyle(() => {
    const p = span(t.value - i * 13, HIT - 380, HIT);
    const q = p * p;
    return { opacity: p > 0 && p < 1 ? 1 - i * 0.12 : 0, transform: [{ translateX: (1 - q) * 250 }, { translateY: (1 - q) * -330 }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: GUARD_X + (IMPACT[0] / 64) * GUARD - size / 2, top: GUARD_Y + (IMPACT[1] / 64) * GUARD - size / 2, width: size, height: size, borderRadius: size, backgroundColor: i === 0 ? '#F2FBFF' : i < 3 ? '#A8E3FF' : '#5FA8D6' }, anim]} />;
}

function ProtectorScene({ streak, protectorsLeft, onDone }: ProtectorCelebrationProps) {
  const timeline = useTimeline(PROTECTOR_MS);
  const { t } = timeline;
  useHaptic(t, HIT, 'medium');
  useHaptic(t, SHATTER, 'error');
  useHaptic(t, SHATTER + 500, 'success');

  const stage = useAnimatedStyle(() => {
    const hit = span(t.value, HIT, HIT + 420);
    const smash = span(t.value, SHATTER, SHATTER + 420);
    const force = (hit > 0 ? 1 - hit : 0) * 9 + (smash > 0 ? 1 - smash : 0) * 12;
    return { transform: [{ translateX: Math.sin(t.value * 0.09) * force }, { translateY: Math.cos(t.value * 0.11) * force * 0.6 }] };
  });
  const flame = useAnimatedStyle(() => {
    const cower = easeOut(span(t.value, 400, 800));
    const free = span(t.value, SHATTER + 60, SHATTER + 900);
    const scale = 1 - cower * 0.12 + (free > 0 ? 0.12 * backOut(free, 2) + 0.22 * hump(free) : 0);
    return { opacity: span(t.value, 0, 300), transform: [{ scale }] };
  });
  const guard = useAnimatedStyle(() => {
    const enter = span(t.value, 520, 940);
    const recoil = hump(span(t.value, HIT, HIT + 360));
    const strain = span(t.value, HIT + 350, SHATTER);
    const tremble = strain < 1 ? Math.sin(t.value * 0.1) * strain * 5 : 0;
    return {
      opacity: t.value < 520 || t.value >= SHATTER ? 0 : 1,
      transform: [{ translateX: -recoil * 14 + tremble }, { translateY: (1 - backOut(enter, 1.5)) * 260 + recoil * 12 }, { rotate: `${-recoil * 8 + tremble * 0.5}deg` }, { scale: 0.7 + easeOut(enter) * 0.3 + strain * 0.05 }],
    };
  });
  const cracksNear = useAnimatedProps(() => ({ strokeDashoffset: 26 * (1 - span(t.value, HIT, HIT + 130)) }));
  const cracksFar = useAnimatedProps(() => ({ strokeDashoffset: 26 * (1 - easeOut(span(t.value, HIT + 380, HIT + 700))) }));
  const flash = useAnimatedStyle(() => {
    const hit = span(t.value, HIT, HIT + 200);
    const smash = span(t.value, SHATTER, SHATTER + 320);
    return { opacity: (hit > 0 ? (1 - hit) * 0.35 : 0) + (smash > 0 ? (1 - smash) * 0.6 : 0) };
  });
  const headline = useAnimatedStyle(() => {
    const p = span(t.value, SHATTER + 550, SHATTER + 950);
    return { opacity: Math.min(1, p * 2), transform: [{ scale: 0.7 + 0.3 * backOut(p) }] };
  });

  return (
    <Scene timeline={timeline} button="Keep going" color={C.flame} onNext={onDone} bg={C.night} backdrop={<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#CDEFFF' }, flash]} />}>
      <Animated.View style={[{ width: STAGE, height: STAGE }, stage]}>
        <Animated.View style={[{ position: 'absolute', left: (STAGE - 180) / 2, top: 62, transformOrigin: '50% 100%' }, flame]}>
          <LiveFlame size={180} glow={0.5} />
        </Animated.View>
        <View style={{ position: 'absolute', left: 0, right: 0, top: GUARD_Y, height: GUARD, alignItems: 'center', justifyContent: 'center' }}>
          <ShockRing t={t} at={SHATTER} size={STAGE * 1.2} color="#A8E3FF" />
          <ShockRing t={t} at={SHATTER + 180} size={STAGE} color={C.flame} />
          <SparkBurst t={t} at={SHATTER} count={14} radius={170} colors={['#A8E3FF', '#fff', C.shield]} size={7} />
        </View>
        <Animated.View style={[{ position: 'absolute', left: GUARD_X, top: GUARD_Y }, guard]}>
          <Shield size={GUARD} />
          <Svg width={GUARD} height={GUARD} viewBox="0 0 64 64" style={{ position: 'absolute' }}>
            <AnimatedPath d={CRACKS_NEAR} animatedProps={cracksNear} strokeDasharray={[26, 26]} strokeDashoffset={26} stroke="#07364F" strokeWidth={1.5} strokeLinecap="round" fill="none" />
            <AnimatedPath d={CRACKS_FAR} animatedProps={cracksFar} strokeDasharray={[26, 26]} strokeDashoffset={26} stroke="#07364F" strokeWidth={1.2} strokeLinecap="round" fill="none" />
          </Svg>
        </Animated.View>
        <View style={{ position: 'absolute', left: GUARD_X, top: GUARD_Y, width: GUARD, height: GUARD }}>
          {SHARDS.map((_, i) => <Shard key={i} i={i} t={t} />)}
        </View>
        {[7, 6, 5, 4, 3, 2, 1, 0].map((i) => <CometDot key={i} i={i} t={t} />)}
        <View style={{ position: 'absolute', left: GUARD_X + (IMPACT[0] / 64) * GUARD, top: GUARD_Y + (IMPACT[1] / 64) * GUARD, alignItems: 'center', justifyContent: 'center', width: 0, height: 0 }}>
          <ShockRing t={t} at={HIT} size={150} color="#fff" duration={420} />
          <SparkBurst t={t} at={HIT} count={8} radius={90} colors={['#F2FBFF', '#A8E3FF']} size={8} />
        </View>
      </Animated.View>

      <Animated.View style={headline}>
        <Txt v="display" center color="#fff">Streak saved!</Txt>
      </Animated.View>
      <Appear t={t} at={SHATTER + 750} style={{ marginTop: S.sm, maxWidth: 310 }}>
        <Txt v="body" center color="#C9C7E6">You missed a week, so a protector took the hit. {streak > 0 ? `Your ${streak} week streak lives on.` : 'You’re still in it.'}</Txt>
      </Appear>
      <Appear t={t} at={SHATTER + 1000} style={{ marginTop: S.xl, flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.nightSoft, borderRadius: R.block, paddingVertical: S.md, paddingHorizontal: S.lg }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {Array.from({ length: MAX_PROTECTORS }, (_, i) => (
            <Slot key={i} t={t} filled={i < protectorsLeft} spent={i === protectorsLeft} />
          ))}
        </View>
        <View style={{ flexShrink: 1 }}>
          <Txt v="h3" color="#fff">{protectorsLeft > 0 ? `${protectorsLeft} protector${protectorsLeft > 1 ? 's' : ''} left` : 'No protectors left'}</Txt>
          <Txt v="small" color="#A5A3C8">Every {PROTECTOR_EVERY} kept weeks earns one.</Txt>
        </View>
      </Appear>
    </Scene>
  );
}

/** One protector in the row. The one just used pops and goes empty. */
function Slot({ t, filled, spent }: { t: Clock; filled: boolean; spent: boolean }) {
  const at = SHATTER + 1300;
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: 1 + (spent ? 0.3 : 0) * hump(span(t.value, at, at + 320)) }] }));
  const full = useAnimatedStyle(() => ({ opacity: filled ? 1 : spent ? 1 - span(t.value, at + 80, at + 240) : 0 }));
  return (
    <Animated.View style={[{ width: 34, height: 34 }, pop]}>
      <View style={{ opacity: 0.35 }}><Shield size={34} filled={false} /></View>
      <Animated.View style={[StyleSheet.absoluteFill, full]}><Shield size={34} /></Animated.View>
    </Animated.View>
  );
}

export function ProtectorCelebration(props: ProtectorCelebrationProps) {
  return (
    <Modal visible animationType="fade" onRequestClose={props.onDone}>
      <ProtectorScene {...props} />
    </Modal>
  );
}
