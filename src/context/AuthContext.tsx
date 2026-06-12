import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User } from '../types';
import { api } from '../services/api/client';
import { subscriptionService } from '../services/subscription';
import { isPremiumActive, PREMIUM_PLAN } from '../constants/subscription';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isPremium: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<User>) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const stored = await api.auth.getStoredUser();
    setUser(stored);
    if (stored) await subscriptionService.initialize(stored.id);
  }, []);

  useEffect(() => {
    refreshUser().finally(() => setIsLoading(false));
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const { user: loggedIn } = await api.auth.login(email, password);
    setUser(loggedIn);
    await subscriptionService.initialize(loggedIn.id);
  };

  const register = async (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }) => {
    const { user: registered } = await api.auth.register(data);
    setUser(registered);
    await subscriptionService.initialize(registered.id);
  };

  const logout = async () => {
    await api.auth.logout();
    setUser(null);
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
        register,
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

export { PREMIUM_PLAN };
