import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { Alert, AppState, AppStateStatus } from 'react-native';
import { User } from '../types';
import { api } from '../services/api/client';
import { getSupabase } from '../lib/supabase';
import { isPremiumActive } from '../constants/subscription';
import { isSessionRevokedError } from '../services/auth/deviceSession';
import { prefetchContent } from '../lib/contentStore';
import { clearHomeSessionCache, prefetchHomeSessionCache } from '../lib/homeSessionCache';
import { resetToAuthWelcome } from '../navigation/authNavigation';
import { useTranslation } from './LocaleContext';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isPremium: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<User>) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const sessionAlertShown = useRef(false);

  const handleSessionRevoked = useCallback(async () => {
    await api.auth.logout();
    setUser(null);
    if (sessionAlertShown.current) return;
    sessionAlertShown.current = true;
    Alert.alert(t('auth.sessionRevokedTitle'), t('auth.sessionRevokedBody'), [
      {
        text: 'OK',
        onPress: () => {
          sessionAlertShown.current = false;
        },
      },
    ]);
  }, [t]);

  const refreshUser = useCallback(async () => {
    try {
      const stored = await api.auth.getStoredUser();
      setUser(stored);
      if (stored) {
        void prefetchContent(stored.activeProgramIds, stored.currentProgramId).then(() =>
          prefetchHomeSessionCache(stored.id)
        );
      }
    } catch (error) {
      if (isSessionRevokedError(error)) {
        await handleSessionRevoked();
      }
    }
  }, [handleSessionRevoked]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const sb = getSupabase();
        if (!sb) {
          setUser(null);
          return;
        }

        const {
          data: { session },
        } = await sb.auth.getSession();

        if (!session?.user) {
          setUser(null);
          return;
        }

        await refreshUser();
      } catch (error) {
        if (isSessionRevokedError(error)) {
          await handleSessionRevoked();
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshUser, handleSessionRevoked]);

  const appState = useRef(AppState.currentState);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (appState.current.match(/inactive|background/) && nextState === 'active') {
        void refreshUser();
      }
      appState.current = nextState;
    });
    return () => sub.remove();
  }, [refreshUser]);

  const login = async (email: string, password: string): Promise<User> => {
    const { user: loggedIn } = await api.auth.login(email, password);
    setUser(loggedIn);
    void prefetchContent(loggedIn.activeProgramIds, loggedIn.currentProgramId).then(() =>
      prefetchHomeSessionCache(loggedIn.id)
    );
    return loggedIn;
  };

  const logout = async () => {
    await api.auth.logout();
    clearHomeSessionCache();
    setUser(null);
    resetToAuthWelcome();
  };

  const updateUser = async (updates: Partial<User>) => {
    if (!user?.id) throw new Error('Not authenticated');
    const updated = await api.auth.updateUser(updates, user.id);
    setUser(updated);
  };

  const isPremium = isPremiumActive(user?.subscriptionStatus, user?.subscriptionExpiresAt);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        isPremium,
        login,
        logout,
        updateUser,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
