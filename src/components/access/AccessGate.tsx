import React from 'react';
import { usePathname } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { SubscriptionExpiredScreen } from './SubscriptionExpiredScreen';

const PATHS_WITHOUT_SUBSCRIPTION = ['/reset-password', '/payment-success'];

/** Bloque toute l'app derrière un écran plein écran si le compte n'a plus d'abonnement actif. */
export function AccessGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isLoading, isAuthenticated, isPremium } = useAuth();

  const isPasswordReset =
    PATHS_WITHOUT_SUBSCRIPTION.some((path) => pathname === path || pathname.startsWith(`${path}/`));

  if (!isLoading && isAuthenticated && !isPremium && !isPasswordReset) {
    return <SubscriptionExpiredScreen />;
  }

  return <>{children}</>;
}
