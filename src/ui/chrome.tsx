import { router } from 'expo-router';
import { useEffect, type ReactNode, type Ref } from 'react';
import { Modal, Pressable, ScrollView, View, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MAX_PROTECTORS, PROTECTOR_EVERY } from '@/domain/habitEngine';
import type { WeekStatus } from '@/domain/types';
import { useDerived } from '@/state/store';

import { Flame, Ring, Shield } from './graphics';
import { Card, Icon, Txt, tap } from './kit';
import { C, F, S, shade } from './theme';

/** How each week looks in the streak overview and calendar. */
export const WEEK_STYLE: Record<WeekStatus, { label: string; bg: string; band: string; icon?: string; fg: string }> = {
  kept: { label: 'Kept', bg: C.flame, band: '#FFEFD6', icon: 'flame', fg: '#fff' },
  protected: { label: 'Protected', bg: C.shield, band: '#D3EFFD', icon: 'shield-checkmark', fg: '#fff' },
  missed: { label: 'Missed', bg: C.line, band: '#F1F2F4', icon: 'close', fg: C.muted },
  'in-progress': { label: 'In progress', bg: C.brandTint, band: C.brandTint, icon: 'ellipsis-horizontal', fg: C.brand },
  paused: { label: 'Paused', bg: '#E0E7FF', band: '#EEF1FF', icon: 'pause', fg: '#6366F1' },
  upcoming: { label: 'Coming up', bg: C.bg, band: 'transparent', fg: C.lineDark },
};

/** Scrollable tab screen with the app's background and max width for web. */
export function Screen({ children, contentStyle, scroll = true, scrollRef, bg = C.bg }: { children: ReactNode; scrollRef?: Ref<ScrollViewInstance>; contentStyle?: StyleProp<ViewStyle>; scroll?: boolean; bg?: string }) {
  const inner = <View style={[{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: S.lg }, contentStyle]}>{children}</View>;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: bg }}>
      {scroll ? (
        <ScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
}

/** Duolingo-style status bar: streak, protectors, level. */
export function StatusBar() {
  const d = useDerived();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: S.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: C.brand, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] }}>
          <Txt v="h3" color="#fff" style={{ fontFamily: F.black, fontSize: 18 }}>X</Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
        <BarLink href="/streak" label={`${d.streak} week streak`}>
          <Flame size={24} lit={d.streak > 0} />
          <Txt v="h3" color={d.streak > 0 ? C.flame : C.muted}>{d.streak}</Txt>
        </BarLink>
        <BarLink href="/streak" label={`${d.protectors} streak protectors`}>
          <Shield size={22} filled={d.protectors > 0} />
          <Txt v="h3" color={d.protectors > 0 ? C.shield : C.muted}>{d.protectors}</Txt>
        </BarLink>
        <BarLink href="/level" label={`Level ${d.level.level}`}>
          <LevelBadge level={d.level.level} progress={d.level.into / d.level.span} />
        </BarLink>
      </View>
    </View>
  );
}

function BarLink({ href, label, children }: { href: '/streak' | '/level'; label: string; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} hitSlop={8} onPress={() => { tap(); router.push(href); }}>
      {({ pressed }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40, opacity: pressed ? 0.6 : 1 }}>{children}</View>}
    </Pressable>
  );
}

/** The level as a medal: a ring that fills towards the next level, with a gold star. */
function LevelBadge({ level, progress }: { level: number; progress: number }) {
  return (
    <View style={{ width: 42, height: 42 }}>
      <Ring size={42} stroke={4} value={progress} color={C.xp} track="#D6D0FF">
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.xp, borderBottomWidth: 3, borderBottomColor: shade(C.xp, 0.25), alignItems: 'center', justifyContent: 'center' }}>
          <Txt v="h3" color="#fff" style={{ fontFamily: F.black, fontSize: level > 99 ? 11 : 15, lineHeight: 18 }}>{level}</Txt>
        </View>
      </Ring>
      <View style={{ position: 'absolute', right: -4, bottom: -2, width: 17, height: 17, borderRadius: 9, backgroundColor: '#FFC800', borderWidth: 2, borderColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="star" size={9} color="#fff" />
      </View>
    </View>
  );
}

/** Week streak and protectors together, compact. */
export function StreakCard({ onPress }: { onPress?: () => void }) {
  const d = useDerived();
  const toNext = PROTECTOR_EVERY - (d.keptTotal % PROTECTOR_EVERY);
  return (
    <Card color={C.brandTint} border="#FFD2BD" onPress={onPress} style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Flame size={60} lit={d.streak > 0} />
        <View style={{ flex: 1 }}>
          <Txt v="display" color={C.flameDeep}>{d.streak}</Txt>
          <Txt v="h3" color={shade(C.flameDeep, 0.1)}>week streak</Txt>
        </View>
        <View style={{ flexDirection: 'row', gap: 2 }}>
          {Array.from({ length: MAX_PROTECTORS }, (_, i) => (
            <Shield key={i} size={36} filled={i < d.protectors} />
          ))}
        </View>
      </View>
      <Txt v="small" color={C.inkSoft}>
        {d.protectors >= MAX_PROTECTORS ? 'Protectors full. A missed week is covered.' : `${d.protectors ? 'A missed week is covered. ' : ''}Next protector in ${toNext} kept week${toNext > 1 ? 's' : ''}.`}
      </Txt>
    </Card>
  );
}

/** Back button and title for pages opened from a tab. */
export function PageHeader({ title }: { title: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
      <CloseButton icon="arrow-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/today'))} />
      <Txt v="h1" style={{ flex: 1 }}>{title}</Txt>
    </View>
  );
}

/** Bottom sheet that springs up over a dimmed backdrop. */
export function Sheet({ visible, onClose, children, title }: { visible: boolean; onClose: () => void; children: ReactNode; title?: string }) {
  const y = useSharedValue(600);
  const o = useSharedValue(0);
  useEffect(() => {
    if (visible) {
      y.value = withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) });
      o.value = withTiming(1, { duration: 200 });
    } else {
      y.value = 600;
      o.value = 0;
    }
  }, [visible, o, y]);
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const dim = useAnimatedStyle(() => ({ opacity: o.value }));
  const close = () => {
    y.set(withTiming(600, { duration: 220, easing: Easing.in(Easing.cubic) }));
    o.set(withTiming(0, { duration: 220 }));
    setTimeout(onClose, 200);
  };
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={close}>
      <Animated.View style={[{ flex: 1, backgroundColor: 'rgba(17,24,39,0.45)' }, dim]}>
        <Pressable style={{ flex: 1 }} onPress={close} />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }, sheet]}>
        <View style={{ width: '100%', maxWidth: 560, backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: S.xl, paddingBottom: 40 }}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: S.lg }} />
          {title && <Txt v="h2" style={{ marginBottom: S.lg }}>{title}</Txt>}
          {children}
        </View>
      </Animated.View>
    </Modal>
  );
}

/** Close or back button for full-screen flows. */
export function CloseButton({ onPress, icon = 'close', color = C.muted }: { onPress: () => void; icon?: string; color?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={12} style={{ padding: 4 }}>
      <Icon name={icon} size={28} color={color} />
    </Pressable>
  );
}
