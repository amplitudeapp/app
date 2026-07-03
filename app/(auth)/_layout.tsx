import { Stack } from 'expo-router';
import { liquidStackScreenOptions } from '../../src/navigation/screenTransitions';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#0B0B0B' },
        ...liquidStackScreenOptions,
      }}
    />
  );
}
