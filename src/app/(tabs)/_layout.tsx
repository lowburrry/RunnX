import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { useEffect, type ComponentProps } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Txt, tap } from '@/ui/kit';
import { C, shade } from '@/ui/theme';

const TABS = [
  { name: 'today', href: '/today', label: 'Today', icon: 'sunny', color: C.brand },
  { name: 'plan', href: '/plan', label: 'Plan', icon: 'calendar', color: '#3B82F6' },
  { name: 'progress', href: '/progress', label: 'Progress', icon: 'trophy', color: C.flame },
  { name: 'social', href: '/social', label: 'Social', icon: 'people', color: C.xp },
  { name: 'profile', href: '/profile', label: 'Profile', icon: 'person', color: C.success },
] as const;

type SlotProps = Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'>;

function TabButton({ isFocused, label, icon, color, ...props }: SlotProps & { label: string; icon: string; color: string }) {
  const s = useSharedValue(1);
  useEffect(() => {
    if (isFocused) s.value = withSequence(withTiming(0.8, { duration: 90 }), withSpring(1, { damping: 6, stiffness: 260 }));
  }, [isFocused, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable {...props} onPress={(e) => { tap(); props.onPress?.(e); }} style={{ flex: 1, alignItems: 'center' }}>
      <Animated.View
        style={[
          { alignItems: 'center', justifyContent: 'center', width: 54, height: 40, borderRadius: 14, borderWidth: 2, borderColor: 'transparent' },
          isFocused && { backgroundColor: color + '18', borderColor: color + '55', borderBottomColor: shade(color, 0.05) + '88' },
          anim,
        ]}>
        <Icon name={isFocused ? icon : `${icon}-outline`} size={24} color={isFocused ? color : C.muted} />
      </Animated.View>
      <Txt v="tiny" color={isFocused ? color : C.muted} style={{ marginTop: 2 }}>{label}</Txt>
    </Pressable>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: '#fff',
            borderTopWidth: 2,
            borderTopColor: C.line,
            paddingTop: 8,
            paddingBottom: Math.max(insets.bottom, 10),
          }}>
          {TABS.map((t) => (
            <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
              <TabButton label={t.label} icon={t.icon} color={t.color} />
            </TabTrigger>
          ))}
        </View>
      </TabList>
    </Tabs>
  );
}
