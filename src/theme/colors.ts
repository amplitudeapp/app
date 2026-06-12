/** Palette sombre */
export const colorsDark = {
  background: '#0B0B0B',
  backgroundSoft: '#111111',
  surface: '#171717',
  surfaceElevated: '#1F1F1F',
  surfaceMuted: '#252525',
  surfaceLight: '#2C2C2C',

  border: '#333333',
  borderSubtle: '#262626',

  text: '#FFFFFF',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  textInverse: '#0B0B0B',

  accent: '#EEDC9A',
  accentDark: '#D4C882',
  accentSubtle: 'rgba(238, 220, 154, 0.14)',
  accentGlow: 'rgba(238, 220, 154, 0.28)',

  coral: '#FF6B4A',
  coralSubtle: 'rgba(255, 107, 74, 0.15)',

  success: '#4ADE80',
  successMuted: 'rgba(74, 222, 128, 0.15)',
  warning: '#FBBF24',
  error: '#F87171',

  overlay: 'rgba(0, 0, 0, 0.65)',
  tabBar: '#1A1A1A',
  white: '#FFFFFF',
  gradientFade: 'rgba(11, 11, 11, 0.95)',
  gradientFadeMid: 'rgba(11, 11, 11, 0.6)',
  scrim: 'rgba(0, 0, 0, 0.5)',
  /** Dégradé sur photos / couvertures (toujours sombre) */
  mediaGradientFade: 'rgba(0, 0, 0, 0.9)',
  mediaGradientFadeMid: 'rgba(0, 0, 0, 0.55)',
  mediaText: '#FFFFFF',
  mediaTextSecondary: 'rgba(255, 255, 255, 0.82)',
  mediaPillBg: 'rgba(255, 255, 255, 0.22)',
} as const;

/** Palette claire */
export const colorsLight = {
  background: '#F2F2F4',
  backgroundSoft: '#EBEBEF',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#E8E8EC',
  surfaceLight: '#E0E0E5',

  border: '#E0E0E5',
  borderSubtle: '#E8E8EC',

  text: '#0A0A0A',
  textSecondary: '#52525B',
  textMuted: '#71717A',
  textInverse: '#FFFFFF',

  accent: '#0A0A0A',
  accentDark: '#000000',
  accentSubtle: 'rgba(10, 10, 10, 0.08)',
  accentGlow: 'rgba(10, 10, 10, 0.12)',

  coral: '#E85A3C',
  coralSubtle: 'rgba(232, 90, 60, 0.12)',

  success: '#16A34A',
  successMuted: 'rgba(22, 163, 74, 0.12)',
  warning: '#CA8A04',
  error: '#DC2626',

  overlay: 'rgba(0, 0, 0, 0.45)',
  tabBar: '#FFFFFF',
  white: '#FFFFFF',
  gradientFade: 'rgba(255, 255, 255, 0.96)',
  gradientFadeMid: 'rgba(255, 255, 255, 0.75)',
  scrim: 'rgba(255, 255, 255, 0.85)',
  mediaGradientFade: 'rgba(0, 0, 0, 0.9)',
  mediaGradientFadeMid: 'rgba(0, 0, 0, 0.55)',
  mediaText: '#FFFFFF',
  mediaTextSecondary: 'rgba(255, 255, 255, 0.82)',
  mediaPillBg: 'rgba(255, 255, 255, 0.22)',
} as const;

export type AppColors = {
  [K in keyof typeof colorsLight]: string;
};

/** @deprecated Préférer useTheme().colors */
export const colors: AppColors = colorsLight;
