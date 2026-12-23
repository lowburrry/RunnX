import Ionicons from '@expo/vector-icons/Ionicons';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/lib/location';
import { StoreProvider, useStore } from '@/state/store';
import { ReminderSync } from '@/ui/reminders';
import { C, FONT_FILES } from '@/ui/theme';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const DemoBar = process.env.EXPO_PUBLIC_DEMO === '1' ? (require('@/demo/bar') as typeof import('@/demo/bar')).DemoBar : null;

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { ready } = useStore();
  const [fontsLoaded] = useFonts({ ...FONT_FILES, ...Ionicons.font });

  useEffect(() => {
    if (ready && fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [ready, fontsLoaded]);

  if (!ready || !fontsLoaded) return null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
      <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
      <Stack.Screen name="workout/[id]" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="record" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
      <Stack.Screen name="complete" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="catalog" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="principles" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="account" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="race-review/index" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="race-review/[id]" options={{ animation: 'slide_from_right' }} />
    </Stack>
  );
}

export default function Layout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StoreProvider>
        <ReminderSync />
        <StatusBar style="dark" />
        {/* Expo Router's own provider reports zero insets on web, which puts buttons under the home indicator. */}
        <SafeAreaProvider>
          {DemoBar && <DemoBar />}
          <Root />
        </SafeAreaProvider>
      </StoreProvider>
    </GestureHandlerRootView>
  );
}
