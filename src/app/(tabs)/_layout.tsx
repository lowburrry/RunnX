import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { useEffect, type ComponentProps } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Txt, tap } from '@/ui/kit';
import { C } from '@/ui/theme';

const TABS = [
  { name: 'today', href: '/today', label: 'Today', icon: 'sunny' },
  { name: 'plan', href: '/plan', label: 'Plan', icon: 'calendar' },
  { name: 'progress', href: '/progress', label: 'Progress', icon: 'trophy' },
  { name: 'social', href: '/social', label: 'Social', icon: 'people' },
  { name: 'profile', href: '/profile', label: 'Profile', icon: 'person' },
] as const;

type SlotProps = Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'>;

function TabButton({ isFocused, label, icon, ...props }: SlotProps & { label: string; icon: string }) {
  const s = useSharedValue(1);
  useEffect(() => {
    if (isFocused) s.value = withSequence(withTiming(0.94, { duration: 90 }), withTiming(1, { duration: 180 }));
  }, [isFocused, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable {...props} onPress={(e) => { tap(); props.onPress?.(e); }} style={{ flex: 1, alignItems: 'center' }}>
      <Animated.View
        style={[
          { alignItems: 'center', justifyContent: 'center', width: 54, height: 40 },
          anim,
        ]}>
        <Icon name={isFocused ? icon : `${icon}-outline`} size={24} color={isFocused ? C.brand : C.muted} />
      </Animated.View>
      <Txt v="tiny" color={isFocused ? C.brandDark : C.muted} style={{ marginTop: 2 }}>{label}</Txt>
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
            backgroundColor: C.card,
            borderTopWidth: 1,
            borderTopColor: C.line,
            paddingTop: 8,
            paddingBottom: Math.max(insets.bottom, 10),
          }}>
          {TABS.map((t) => (
            <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
              <TabButton label={t.label} icon={t.icon} />
            </TabTrigger>
          ))}
        </View>
      </TabList>
    </Tabs>
  );
}
