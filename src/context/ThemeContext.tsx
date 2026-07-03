import React, { createContext, useContext } from 'react';
import { AppColors, colorsDark } from '../theme/colors';
import { AppShadows, shadowsDark } from '../theme/shadows';

export type ThemeMode = 'dark';

type ThemeContextValue = {
  mode: ThemeMode;
  colors: AppColors;
  shadows: AppShadows;
  isDark: boolean;
};

const themeValue: ThemeContextValue = {
  mode: 'dark',
  colors: colorsDark,
  shadows: shadowsDark,
  isDark: true,
};

const ThemeContext = createContext<ThemeContextValue>(themeValue);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <ThemeContext.Provider value={themeValue}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
