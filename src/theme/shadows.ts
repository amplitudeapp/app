import { Platform, ViewStyle } from 'react-native';

function baseShadows(accentShadowColor: string, accentOpacity = 0.35) {
  return {
    sm: Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
      },
      android: { elevation: 4 },
      default: {},
    }),
    md: Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.18,
        shadowRadius: 24,
      },
      android: { elevation: 8 },
      default: {},
    }),
    lg: Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 16 },
        shadowOpacity: 0.25,
        shadowRadius: 32,
      },
      android: { elevation: 12 },
      default: {},
    }),
    accent: Platform.select<ViewStyle>({
      ios: {
        shadowColor: accentShadowColor,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: accentOpacity,
        shadowRadius: 20,
      },
      android: { elevation: 6 },
      default: {},
    }),
  };
}

/** Halo accent — mode sombre */
export const shadowsDark = baseShadows('#EEDC9A', 0.32);

const noShadow = Platform.select<ViewStyle>({
  ios: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
  },
  android: { elevation: 0 },
  default: {},
});

/** Pas d’ombres — mode clair */
export const shadowsLight = {
  sm: noShadow,
  md: noShadow,
  lg: noShadow,
  accent: noShadow,
};

/** @deprecated Préférer useTheme().shadows */
export const shadows = shadowsLight;

export type AppShadows = typeof shadowsLight;
