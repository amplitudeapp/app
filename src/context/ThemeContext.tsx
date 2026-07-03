import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppColors, colorsDark, colorsLight } from '../theme/colors';
import { AppShadows, shadowsDark, shadowsLight } from '../theme/shadows';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'amplitude_theme_mode';
const EXPLICIT_KEY = 'amplitude_theme_explicit';

type ThemeContextValue = {
  mode: ThemeMode;
  colors: AppColors;
  shadows: AppShadows;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

type ThemeProviderProps = {
  children: React.ReactNode;
  /** Force un mode fixe pour ce sous-arbre (ignore la préférence utilisateur). */
  forcedMode?: ThemeMode;
};

export function ThemeProvider({ children, forcedMode }: ThemeProviderProps) {
  const [mode, setModeState] = useState<ThemeMode>(forcedMode ?? 'dark');
  useEffect(() => {
    if (forcedMode) return;
    Promise.all([
      AsyncStorage.getItem(STORAGE_KEY),
      AsyncStorage.getItem(EXPLICIT_KEY),
    ]).then(([stored, explicit]) => {
      if (explicit === 'true' && (stored === 'light' || stored === 'dark')) {
        setModeState(stored);
      }
    });
  }, [forcedMode]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.multiSet([
      [STORAGE_KEY, next],
      [EXPLICIT_KEY, 'true'],
    ]).catch(() => {});
  }, []);

  const toggleMode = useCallback(() => {
    setModeState((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      AsyncStorage.multiSet([
        [STORAGE_KEY, next],
        [EXPLICIT_KEY, 'true'],
      ]).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const isDark = mode === 'dark';
    const palette = isDark ? colorsDark : colorsLight;
    const colors = palette as AppColors;
    const shadows = isDark ? shadowsDark : shadowsLight;
    return {
      mode,
      colors,
      shadows,
      isDark,
      setMode,
      toggleMode,
    };
  }, [mode, setMode, toggleMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
