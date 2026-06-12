import React, { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';

export function PremiumPromptOnLaunch() {
  const { isAuthenticated, isPremium, isLoading, user } = useAuth();
  const { showPremiumModal } = useSubscription();

  useEffect(() => {
    if (isLoading || !isAuthenticated || isPremium || !user?.onboardingCompleted) return;

    const timer = setTimeout(() => {
      showPremiumModal('home');
    }, 2500);

    return () => clearTimeout(timer);
  }, [isLoading, isAuthenticated, isPremium, user?.onboardingCompleted, showPremiumModal]);

  return null;
}
