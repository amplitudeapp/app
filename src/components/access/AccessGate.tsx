import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { SubscriptionExpiredScreen } from './SubscriptionExpiredScreen';

/** Bloque toute l'app derrière un écran plein écran si le compte n'a plus d'abonnement actif. */
export function AccessGate({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated, isPremium } = useAuth();

  if (!isLoading && isAuthenticated && !isPremium) {
    return <SubscriptionExpiredScreen />;
  }

  return <>{children}</>;
}
