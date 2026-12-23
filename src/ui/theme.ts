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

export const F = {
  regular: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  heavy: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black',
};

export const R = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };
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
