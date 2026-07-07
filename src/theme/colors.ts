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
  /** Nav active (fond sombre subtil / icône+texte doré discret) */
  navActiveBg: 'rgba(238, 220, 154, 0.16)',
  navActiveContent: '#EEDC9A',
  /** Segmented tab bar (container / pastille active) */
  tabBarContainerBg: '#171717',
  tabBarActivePillBg: '#2C2C2C',
  /** Badge icône listes (fond vert sombre / icône accent) */
  listIconBadgeBg: '#1B2A24',
  listIconBadgeColor: '#EEDC9A',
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

export type AppColors = {
  [K in keyof typeof colorsDark]: string;
};
