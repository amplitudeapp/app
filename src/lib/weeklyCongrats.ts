import AsyncStorage from '@react-native-async-storage/async-storage';
import { format, startOfWeek } from 'date-fns';

export function weeklyCongratsStorageKey(programId: string): string {
  const weekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  return `weekly_congrats_${programId}_${weekStart}`;
}

export async function wasWeeklyCongratsShown(programId: string): Promise<boolean> {
  const value = await AsyncStorage.getItem(weeklyCongratsStorageKey(programId));
  return value === '1';
}

export async function markWeeklyCongratsShown(programId: string): Promise<void> {
  await AsyncStorage.setItem(weeklyCongratsStorageKey(programId), '1');
}
