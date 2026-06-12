import { router } from 'expo-router';
import React, { createContext, useContext, useState, useCallback } from 'react';
import { PremiumModal } from '../components/subscription/PremiumModal';
import { useAuth } from './AuthContext';
import { api } from '../services/api/client';

type PromptReason = 'onboarding' | 'program' | 'session' | 'home' | 'community';

interface SubscriptionContextValue {
  showPremiumModal: (reason?: PromptReason) => void;
  hidePremiumModal: () => void;
  requirePremium: (reason?: PromptReason) => boolean;
}

const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const { isPremium } = useAuth();
  const [visible, setVisible] = useState(false);
  const [reason, setReason] = useState<PromptReason>('home');

  const showPremiumModal = useCallback((r: PromptReason = 'home') => {
    setReason(r);
    setVisible(true);
    api.auth.incrementPremiumPrompt().catch(() => {});
  }, []);

  const hidePremiumModal = useCallback(() => setVisible(false), []);

  const requirePremium = useCallback(
    (r: PromptReason = 'program'): boolean => {
      if (isPremium) return true;
      showPremiumModal(r);
      return false;
    },
    [isPremium, showPremiumModal]
  );

  const handleSubscribe = () => {
    setVisible(false);
    router.push('/subscription');
  };

  return (
    <SubscriptionContext.Provider value={{ showPremiumModal, hidePremiumModal, requirePremium }}>
      {children}
      <PremiumModal
        visible={visible}
        reason={reason}
        onClose={hidePremiumModal}
        onSubscribe={handleSubscribe}
      />
    </SubscriptionContext.Provider>
  );
}

export function useSubscription() {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error('useSubscription must be used within SubscriptionProvider');
  return ctx;
}
