import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, Easing } from 'react-native-reanimated';

import { C, F, R, S, TABULAR, shade } from './theme';

/** Press feedback: a short, smooth settle rather than a bounce. */
const PRESS_IN = { duration: 90, easing: Easing.out(Easing.quad) };
const PRESS_OUT = { duration: 180, easing: Easing.out(Easing.cubic) };

export type IconName = keyof typeof Ionicons.glyphMap;

export function Icon({ name, size = 20, color = C.ink, style }: { name: string; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  return <Ionicons name={name as IconName} size={size} color={color} style={style} />;
}

export function tap(kind: 'light' | 'medium' | 'success' | 'error' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'error') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  else if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

type TxtVariant = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'label' | 'tiny';

const TXT: Record<TxtVariant, TextStyle> = {
  display: { ...TABULAR, fontFamily: F.black, fontSize: 38, lineHeight: 44, letterSpacing: -0.8 },
  h1: { fontFamily: F.black, fontSize: 27, lineHeight: 34, letterSpacing: -0.4 },
  h2: { fontFamily: F.heavy, fontSize: 21, lineHeight: 28, letterSpacing: -0.2 },
  h3: { fontFamily: F.heavy, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: F.regular, fontSize: 15, lineHeight: 22, letterSpacing: -0.1 },
  small: { fontFamily: F.regular, fontSize: 13, lineHeight: 19 },
  label: { fontFamily: F.heavy, fontSize: 12.5, lineHeight: 16, letterSpacing: 0.3, textTransform: 'uppercase' },
  tiny: { fontFamily: F.bold, fontSize: 11, lineHeight: 14 },
};

export function Txt({ v = 'body', color = C.ink, style, children, center, numberOfLines, onPress }: { v?: TxtVariant; color?: string; style?: StyleProp<TextStyle>; children: ReactNode; center?: boolean; numberOfLines?: number; onPress?: () => void }) {
  return (
    <Text onPress={onPress} numberOfLines={numberOfLines} style={[TXT[v], { color }, center && { textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

/**
 * Chunky 3D button. The face sits on a darker lip and sinks into it when pressed.
 */
export function Button({
  title,
  onPress,
  color = C.brand,
  textColor = '#fff',
  icon,
  variant = 'solid',
  size = 'lg',
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  color?: string;
  textColor?: string;
  icon?: string;
  variant?: 'solid' | 'outline' | 'ghost';
  size?: 'md' | 'lg';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const press = useSharedValue(0);
  const lip = size === 'lg' ? 5 : 4;
  const face = useAnimatedStyle(() => ({ transform: [{ translateY: press.value * (lip - 1) }] }));
  const solid = variant === 'solid';
  const bg = disabled ? C.line : solid ? color : '#fff';
  const lipColor = disabled ? C.lineDark : solid ? shade(color, 0.2) : C.line;
  const fg = disabled ? C.muted : solid ? textColor : color;

  if (variant === 'ghost') {
    return (
      <Pressable onPress={() => { tap(); onPress?.(); }} style={[{ paddingVertical: 10, alignItems: 'center' }, style]} hitSlop={8}>
        {({ pressed }) => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 }}>
            {icon && <Icon name={icon} size={18} color={color} />}
            <Txt v="label" color={color}>{title}</Txt>
          </View>
        )}
      </Pressable>
    );
  }

  return (
    <Pressable
      disabled={disabled}
      onPressIn={() => { press.value = withTiming(1, PRESS_IN); }}
      onPressOut={() => { press.value = withTiming(0, PRESS_OUT); }}
      onPress={() => { tap('medium'); onPress?.(); }}
      style={[{ borderRadius: R.md, backgroundColor: lipColor, paddingBottom: lip }, style]}>
      <Animated.View
        style={[
          {
            backgroundColor: bg,
            borderRadius: R.md,
            paddingVertical: size === 'lg' ? 15 : 10,
            paddingHorizontal: S.lg,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            borderWidth: solid ? 0 : 2,
            borderColor: C.line,
          },
          face,
        ]}>
        {icon && <Icon name={icon} size={size === 'lg' ? 20 : 17} color={fg} />}
        <Txt v="label" color={fg} style={{ fontSize: size === 'lg' ? 14 : 12.5 }}>{title}</Txt>
      </Animated.View>
    </Pressable>
  );
}

/** Rounded card with a soft lip, Duolingo-style. Pressable when onPress is given. */
export function Card({ children, style, onPress, color = C.card, border = C.line }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; color?: string; border?: string }) {
  const press = useSharedValue(0);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: press.value * 1.5 }] }));
  const body = (
    <Animated.View style={[styles.card, { backgroundColor: color, borderColor: border, borderBottomColor: shade(border === C.line ? C.lineDark : border, 0.08) }, anim, style]}>
      {children}
    </Animated.View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPressIn={() => { press.value = withTiming(1, PRESS_IN); }}
      onPressOut={() => { press.value = withTiming(0, PRESS_OUT); }}
      onPress={() => { tap(); onPress(); }}>
      {body}
    </Pressable>
  );
}

export function Pill({ icon, text, color, tint, style }: { icon?: string; text: string; color: string; tint: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: tint, paddingHorizontal: 10, paddingVertical: 5, borderRadius: R.pill, alignSelf: 'flex-start' }, style]}>
      {icon && <Icon name={icon} size={14} color={color} />}
      <Txt v="tiny" color={color} style={{ fontSize: 12 }}>{text}</Txt>
    </View>
  );
}

/** Animated progress bar with a glossy highlight. */
export function ProgressBar({ value, color = C.success, height = 14, track = C.line }: { value: number; color?: string; height?: number; track?: string }) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withSpring(Math.max(0, Math.min(1, value)), { damping: 16, stiffness: 120 });
  }, [value, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', borderRadius: height, backgroundColor: color }, fill]}>
        <View style={{ position: 'absolute', top: height * 0.22, left: height * 0.5, right: height * 0.5, height: Math.max(2, height * 0.22), borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.35)' }} />
      </Animated.View>
    </View>
  );
}

/** Big selectable answer card used in onboarding and settings. Pops when picked. */
export function OptionCard({ selected, onPress, title, subtitle, icon, color = C.brand, compact }: { selected: boolean; onPress: () => void; title: string; subtitle?: string; icon?: string; color?: string; compact?: boolean }) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      onPress={() => {
        tap();
        s.set(withSequence(withTiming(0.98, PRESS_IN), withTiming(1, PRESS_OUT)));
        onPress();
      }}>
      <Animated.View
        style={[
          styles.option,
          compact && { paddingVertical: 12 },
          selected && { borderColor: color, backgroundColor: color + '14', borderBottomColor: shade(color, 0.1) },
          anim,
        ]}>
        {icon && (
          <View style={[styles.optionIcon, { backgroundColor: selected ? color : C.bg }]}>
            <Icon name={icon} size={22} color={selected ? '#fff' : C.inkSoft} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Txt v="h3" color={selected ? shade(color, 0.15) : C.ink}>{title}</Txt>
          {subtitle && <Txt v="small" color={C.inkSoft}>{subtitle}</Txt>}
        </View>
      </Animated.View>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, color = C.brand }: { label: string; selected: boolean; onPress: () => void; color?: string }) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      onPress={() => {
        tap();
        s.set(withSequence(withTiming(0.96, PRESS_IN), withTiming(1, PRESS_OUT)));
        onPress();
      }}>
      <Animated.View style={[styles.chip, selected && { backgroundColor: color, borderColor: shade(color, 0.15) }, anim]}>
        <Txt v="h3" color={selected ? '#fff' : C.inkSoft} style={{ fontSize: 15 }}>{label}</Txt>
      </Animated.View>
    </Pressable>
  );
}

/** Counts a number up from 0 for celebration moments. */
export function CountUp({ to, duration = 900, style, prefix = '' }: { to: number; duration?: number; style?: StyleProp<TextStyle>; prefix?: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = Date.now();
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setN(Math.round(to * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, duration]);
  return <Text style={style}>{prefix}{n}</Text>;
}

/** Fades content in with a small rise; for staggered lists pass delay. */
export function Rise({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const p = useSharedValue(0);
  useEffect(() => {
    const t = setTimeout(() => { p.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }); }, delay);
    return () => clearTimeout(t);
  }, [delay, p]);
  const anim = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: (1 - p.value) * 8 }] }));
  return <Animated.View style={[anim, style]}>{children}</Animated.View>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: S.xl, marginBottom: S.md }}>
      <Txt v="h2">{children}</Txt>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: R.lg,
    borderWidth: 2,
    borderBottomWidth: 4,
    padding: S.lg,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: C.line,
    borderBottomColor: C.lineDark,
    backgroundColor: '#fff',
    borderRadius: R.lg,
    paddingVertical: 16,
    paddingHorizontal: S.lg,
  },
  optionIcon: { width: 44, height: 44, borderRadius: R.tile, alignItems: 'center', justifyContent: 'center' },
  chip: {
    minWidth: 48,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: R.tile,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: C.line,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
