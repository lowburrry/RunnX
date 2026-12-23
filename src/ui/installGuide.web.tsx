import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { isInstalled, isIPhone } from '@/lib/push.web';

import { Sheet } from './chrome';
import { Button, Icon, Txt } from './kit';
import { C, F, R, S } from './theme';

type InstallPrompt = Event & {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const displayMode = typeof window === 'undefined' ? null : window.matchMedia('(display-mode: standalone)');
const listeners = new Set<() => void>();
let prompt: InstallPrompt | null = null;
let installed = false;

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function snapshot() {
  if (installed || isInstalled()) return 'installed';
  return prompt ? 'prompt' : 'manual';
}

async function requestInstall() {
  const event = prompt;
  if (!event) return false;
  prompt = null;
  notify();
  try {
    return (await event.prompt()).outcome === 'accepted';
  } catch {
    return false;
  }
}

if (typeof window !== 'undefined') {
  displayMode?.addEventListener('change', notify);
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    prompt = event as InstallPrompt;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    prompt = null;
    notify();
  });
  if (!__DEV__ && window.isSecureContext && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch((error) => console.warn('RunnX offline setup failed:', error));
  }
}

function instructions() {
  const { userAgent } = navigator;
  if (isIPhone()) {
    const inSafari = !/CriOS|FxiOS|EdgiOS|FBAN|FBAV|Instagram|Line\//.test(userAgent);
    return [
      ['share-outline', `${inSafari ? 'Tap' : 'Open this page in Safari, then tap'} Share. Can’t see it? It’s inside Safari’s page menu.`],
      ['add-circle-outline', 'Scroll down and tap Add to Home Screen.'],
      ['phone-portrait-outline', 'Turn on Open as Web App if shown, then tap Add.'],
    ];
  }
  if (/Android/i.test(userAgent)) {
    return [
      ['ellipsis-vertical', 'Open this page in Chrome and tap the ⋮ menu.'],
      ['add-circle-outline', 'Choose Add to Home screen, then Install if asked.'],
      ['phone-portrait-outline', 'Tap the RunnX icon on your home screen to start.'],
    ];
  }
  return /Macintosh/i.test(userAgent) && /Safari/i.test(userAgent) && !/Chrome|Edg|Firefox/i.test(userAgent)
    ? [
        ['share-outline', 'In Safari, open File and choose Add to Dock.'],
        ['apps-outline', 'Click Add, then open RunnX from your Dock.'],
      ]
    : [
        ['download-outline', 'In Chrome or Edge, use the install icon in the address bar, or look for Install in the browser menu.'],
        ['apps-outline', 'Confirm, then open RunnX from your apps.'],
      ];
}

/** How to install on this device, step by step. */
export function InstallSteps() {
  return (
    <View style={{ gap: S.md }}>
      {instructions().map(([icon, step], index) => (
        <View key={step} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <View aria-hidden style={{ backgroundColor: C.brandTint, padding: 8, borderRadius: R.sm }}>
            <Icon name={icon} color={C.brandDark} />
          </View>
          <Txt v="body" style={{ flex: 1 }}>{index + 1}. {step}</Txt>
        </View>
      ))}
    </View>
  );
}

function InstallIcon({ onBrand }: { onBrand: boolean }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.set(withRepeat(withSequence(withTiming(-4, { duration: 300 }), withTiming(0, { duration: 300 })), 3, false, undefined, ReduceMotion.System));
  }, [y]);
  const motion = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  return (
    <View aria-hidden style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: onBrand ? '#fff' : C.brandTint, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="phone-portrait-outline" size={28} color={C.brandDark} />
      <Animated.View style={[{ position: 'absolute', left: 13, top: 12 }, motion]}>
        <Icon name="arrow-down" size={14} color={C.brandDark} />
      </Animated.View>
    </View>
  );
}

export function InstallGuide({ onBrand = false }: { onBrand?: boolean }) {
  const state = useSyncExternalStore(subscribe, snapshot, () => 'manual');
  const [open, setOpen] = useState(false);
  if (state === 'installed') return null;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Install RunnX"
        accessibilityHint="Shows how to add RunnX as an app"
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          marginTop: onBrand ? 0 : S.md,
          padding: S.sm,
          flexDirection: 'row',
          alignItems: 'center',
          gap: S.md,
          borderRadius: R.md,
          borderWidth: 1,
          borderColor: onBrand ? '#FFE6DB' : C.line,
          backgroundColor: onBrand ? C.brandTint : '#fff',
          opacity: pressed ? 0.8 : 1,
        })}>
        <InstallIcon onBrand={onBrand} />
        <View style={{ flex: 1 }}>
          <Txt v="body" style={{ fontFamily: F.black }}>Install RunnX</Txt>
          <Txt v="small" color={C.inkSoft}>Add it to your home screen or apps.</Txt>
        </View>
        <Icon name="chevron-forward" color={C.muted} size={18} />
      </Pressable>
      {open && (
        <Sheet visible onClose={() => setOpen(false)} title="Install RunnX">
          <View style={{ gap: S.md }}>
            <InstallSteps />
            {!window.isSecureContext && <Txt v="small" color={C.inkSoft}>Use the HTTPS version of this site to install.</Txt>}
            {state === 'prompt' && <Button title="Install app" onPress={async () => { if (await requestInstall()) setOpen(false); }} />}
            <Button title="Done" variant="ghost" color={C.ink} onPress={() => setOpen(false)} />
          </View>
        </Sheet>
      )}
    </>
  );
}
