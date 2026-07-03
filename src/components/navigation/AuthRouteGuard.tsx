import { useEffect } from 'react';
import { useSegments } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { resetToAuthWelcome } from '../../navigation/authNavigation';

/** Redirige vers l'auth si l'utilisateur accède à un écran protégé sans session. */
export function AuthRouteGuard() {
  const { isAuthenticated, isLoading } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (isLoading || isAuthenticated) return;

    const root = segments[0];
    // Laisser index/(auth) gérer la redirection initiale — évite un reset au cold start.
    if (!root || root === 'index' || root === '(auth)') return;

    resetToAuthWelcome();
  }, [isAuthenticated, isLoading, segments]);

  return null;
}
