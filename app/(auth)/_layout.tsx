import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { liquidStackScreenOptions } from '../../src/navigation/screenTransitions';
import { useTheme } from '../../src/context/ThemeContext';

function AuthDarkTheme() {
  const { isDark, setMode } = useTheme();

  useEffect(() => {
    if (!isDark) setMode('dark');
  }, [isDark, setMode]);

  return null;
}

export default function AuthLayout() {
  return (
    <>
      <AuthDarkTheme />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#0B0B0B' },
          ...liquidStackScreenOptions,
        }}
      />
    </>
  );
}
