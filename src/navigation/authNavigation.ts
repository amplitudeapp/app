import { router } from 'expo-router';

/** Redirige vers l'écran d'accueil auth sans manipuler la pile (évite les crashs iOS). */
export function resetToAuthWelcome() {
  router.replace('/(auth)/welcome');
}
