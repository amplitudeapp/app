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

/** Halo accent */
export const shadowsDark = baseShadows('#E3D3A4', 0.32);

export type AppShadows = typeof shadowsDark;
