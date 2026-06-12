import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { SCREEN_TRANSITION_MS } from '../lib/motion';

/**
 * Push horizontal : nouvelle page depuis la droite, retour vers la droite au pop.
 * (comportement natif iOS / slide_from_right sur Android)
 */
export const liquidStackScreenOptions: NativeStackNavigationOptions = {
  animation: 'slide_from_right',
  animationDuration: SCREEN_TRANSITION_MS,
  gestureEnabled: true,
  fullScreenGestureEnabled: true,
};

/** Modales plein écran — même push horizontal */
export const liquidModalScreenOptions: NativeStackNavigationOptions = {
  ...liquidStackScreenOptions,
  presentation: 'modal',
};
