import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import type { TextStyle } from 'react-native';

/**
 * RunnX design tokens: a training log, not a game.
 * Warm paper and charcoal carry the app. Orange means action and streaks; every
 * other colour is there to say something, such as effort, XP or a finished run.
 * Rewards get the bright ones: level, star and protector.
 */
export const C = {
  brand: '#EC5016',
  brandDark: '#BF3D0B',
  brandTint: '#FCF0EA',
  brandLine: '#F3D3C4',
  flame: '#F08A12',
  flameDeep: '#D9450A',
  xp: '#5A4BB5',
  xpTint: '#F1EFF9',
  xpLine: '#DAD5EE',
  level: '#6C5CE7',
  levelLine: '#D6D0FF',
  star: '#FFC800',
  protector: '#1CB0F6',
  shield: '#2A8ABF',
  shieldDark: '#1C5F87',
  shieldTint: '#EAF3F8',
  shieldLine: '#C8DFEC',
  success: '#2B965A',
  successDark: '#1E7042',
  successTint: '#EDF5F0',
  successLine: '#CADFD2',
  info: '#3069BF',
  infoTint: '#EBF1F9',
  warn: '#C67A10',
  warnDark: '#87500A',
  warnTint: '#FAF3E5',
  warnLine: '#EBD6AC',
  danger: '#CF3D34',
  dangerDark: '#A32B24',
  dangerTint: '#FAEDEB',
  dangerLine: '#EECAC6',
  ink: '#1C1917',
  inkSoft: '#57514B',
  muted: '#736C64',
  line: '#E7E2DB',
  lineDark: '#CFC8BE',
  bg: '#F7F5F2',
  card: '#FFFFFF',
  night: '#1D1A18',
  nightSoft: '#2D2926',
  nightLine: '#443E39',
  nightText: '#DAD4CC',
  nightMuted: '#ADA59B',
  nightGood: '#8FD3A8',
  nightWarn: '#F3C871',
  nightBad: '#F0A49C',
};

/**
 * The app's typeface, chosen here only. To switch, install another @expo-google-fonts
 * package and change the three imports and these two maps.
 */
export const FONT_FILES = { Inter_400Regular, Inter_600SemiBold, Inter_700Bold };
export const F = {
  regular: 'Inter_400Regular',
  bold: 'Inter_600SemiBold',
  black: 'Inter_700Bold',
} satisfies Record<string, keyof typeof FONT_FILES>;

/** Digits of equal width, for anything that counts or lines up. */
export const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };

export const R = { sm: 8, md: 10, lg: 14, xl: 18, pill: 999 };
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

/** Darkens a hex colour. */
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
