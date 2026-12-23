import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import type { TextStyle } from 'react-native';

/**
 * RunnX design tokens.
 * Duolingo-style: bright, chunky, rounded, with a 3D "lip" under buttons and cards.
 * Runna-style: workout colours by intensity, clean data on cards.
 */
export const C = {
  brand: '#FF6B2C',
  brandDark: '#E0521A',
  brandTint: '#FFEFE7',
  flame: '#FF9600',
  flameDeep: '#FF4B00',
  xp: '#6C5CE7',
  xpTint: '#EFECFF',
  shield: '#1CB0F6',
  shieldTint: '#E5F6FE',
  success: '#22C55E',
  successDark: '#16A34A',
  successTint: '#E8FBEF',
  warn: '#F59E0B',
  warnTint: '#FFF6E5',
  danger: '#EF4444',
  ink: '#1F2937',
  inkSoft: '#4B5563',
  muted: '#9CA3AF',
  line: '#E5E7EB',
  lineDark: '#D1D5DB',
  bg: '#F7F7F5',
  card: '#FFFFFF',
  night: '#141322',
  nightSoft: '#24223A',
};

/**
 * The app's typeface, chosen here only. To switch, install another @expo-google-fonts
 * package and change the four imports and these two maps.
 */
export const FONT_FILES = { Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold };
export const F = {
  regular: 'Inter_500Medium',
  bold: 'Inter_600SemiBold',
  heavy: 'Inter_700Bold',
  black: 'Inter_800ExtraBold',
} satisfies Record<string, keyof typeof FONT_FILES>;

/** Digits of equal width, for anything that counts or lines up. */
export const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };

/** sm to xl are for cards, buttons and sheets. chip, tile and block are for the small shapes inside them. */
export const R = { sm: 8, md: 12, lg: 17, xl: 22, chip: 9, tile: 11, block: 14, pill: 999 };
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

/** Darkens a hex colour, used for the 3D lip under buttons. */
export function shade(hex: string, amount = 0.18): string {
  const h = hex.slice(1);
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 - amount))));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function alpha(hex: string, a: number): string {
  return hex + Math.round(a * 255).toString(16).padStart(2, '0');
}
