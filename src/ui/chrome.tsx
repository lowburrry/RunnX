import { useEffect, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDerived } from '@/state/store';

import { Flame, Shield } from './graphics';
import { Icon, Txt } from './kit';
import { C, F, R, S } from './theme';

/** Scrollable tab screen with the app's background and max width for web. */
export function Screen({ children, contentStyle, scroll = true, bg = C.bg }: { children: ReactNode; contentStyle?: StyleProp<ViewStyle>; scroll?: boolean; bg?: string }) {
  const inner = <View style={[{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: S.lg }, contentStyle]}>{children}</View>;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: bg }}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Flame size={24} lit={d.streak > 0} />
          <Txt v="h3" color={d.streak > 0 ? C.flame : C.muted}>{d.streak}</Txt>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Shield size={22} filled={d.protectors > 0} />
          <Txt v="h3" color={d.protectors > 0 ? C.shield : C.muted}>{d.protectors}</Txt>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.xpTint, paddingHorizontal: 10, paddingVertical: 4, borderRadius: R.pill }}>
          <Icon name="star" size={15} color={C.xp} />
          <Txt v="h3" color={C.xp} style={{ fontSize: 15 }}>Lv {d.level.level}</Txt>
        </View>
      </View>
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
