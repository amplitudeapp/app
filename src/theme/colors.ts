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
  /** Doré lisible pour texte/icônes/bordures (identique à accent en sombre, illisible en clair sinon) */
  accentText: '#EEDC9A',

  coral: '#FF6B4A',
  coralSubtle: 'rgba(255, 107, 74, 0.15)',

  success: '#4ADE80',
  successMuted: 'rgba(74, 222, 128, 0.15)',
  warning: '#FBBF24',
  error: '#F87171',

  overlay: 'rgba(0, 0, 0, 0.65)',
  tabBar: '#1A1A1A',
  /** Bouton primaire (fond / texte) */
  buttonPrimaryBg: '#EEDC9A',
  buttonPrimaryText: '#0B0B0B',
  /** Bouton secondaire (fond) */
  buttonSecondaryBg: '#1F1F1F',
  /** Bouton secondaire (texte) */
  buttonSecondaryText: '#FFFFFF',
  /** Bouton tertiaire / ghost (texte) */
  buttonTertiaryText: '#EEDC9A',
  /** Nav active (fond / icône+texte) */
  navActiveBg: '#EEDC9A',
  navActiveContent: '#0B0B0B',
  /** Segmented tab bar (container / pastille active) */
  tabBarContainerBg: '#171717',
  tabBarActivePillBg: '#EEDC9A',
  /** Bouton "play" sur les cards (fond / icône, ProgramCard) */
  playButtonBg: '#EEDC9A',
  playButtonIcon: '#FFFFFF',
  /** Icône paramètres (fond / icône) */
  settingsIconBg: 'rgba(238, 220, 154, 0.14)',
  settingsIconColor: '#EEDC9A',
  /** Bouton retour flottant sur photo (cover programme/méthode) */
  mediaBackButtonBg: 'rgba(0, 0, 0, 0.65)',
  /** Toggle "Voir les consignes" (training complémentaire) — jaune en sombre */
  descriptionToggleColor: '#EEDC9A',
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
  textInverse: '#0A0A0A',

  accent: '#EEDC9A',
  accentDark: '#D4C882',
  accentSubtle: 'rgba(238, 220, 154, 0.18)',
  accentGlow: 'rgba(238, 220, 154, 0.28)',
  /** Doré foncé, lisible sur fond blanc (contraste ~5:1) */
  accentText: '#8A6D1F',

  coral: '#E85A3C',
  coralSubtle: 'rgba(232, 90, 60, 0.12)',

  success: '#16A34A',
  successMuted: 'rgba(22, 163, 74, 0.12)',
  warning: '#CA8A04',
  error: '#DC2626',

  overlay: 'rgba(0, 0, 0, 0.45)',
  tabBar: '#FFFFFF',
  /** Bouton primaire (fond / texte) — noir, pas de jaune */
  buttonPrimaryBg: '#1C1C1E',
  buttonPrimaryText: '#FFFFFF',
  /** Bouton secondaire (fond) — noir/gris, pas de jaune */
  buttonSecondaryBg: '#1C1C1E',
  /** Bouton secondaire (texte) */
  buttonSecondaryText: '#FFFFFF',
  /** Bouton tertiaire / ghost (texte) — gris foncé, pas de jaune */
  buttonTertiaryText: '#3F3F46',
  /** Nav active (fond noir / icône+texte jaune) */
  navActiveBg: '#1C1C1E',
  navActiveContent: '#EEDC9A',
  /** Segmented tab bar (container gris / pastille active blanche) */
  tabBarContainerBg: '#E8E8EC',
  tabBarActivePillBg: '#FFFFFF',
  /** Bouton "play" sur les cards (fond gris / icône noire) */
  playButtonBg: '#E0E0E5',
  playButtonIcon: '#0A0A0A',
  /** Icône paramètres (fond gris / icône noire) */
  settingsIconBg: '#E8E8EC',
  settingsIconColor: '#0A0A0A',
  /** Bouton retour flottant sur photo (cover programme/méthode) — givré clair, pas foncé */
  mediaBackButtonBg: 'rgba(255, 255, 255, 0.88)',
  /** Toggle "Voir les consignes" (training complémentaire) — inchangé en clair */
  descriptionToggleColor: '#52525B',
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
