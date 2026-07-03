import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SessionLog } from '../types';

const RESTART_PREFIX = 'program_restart_at_';
const COMPLETE_SHOWN_PREFIX = 'program_complete_shown_';

function restartKey(programId: string) {
  return `${RESTART_PREFIX}${programId}`;
}

function completeShownKey(programId: string) {
  return `${COMPLETE_SHOWN_PREFIX}${programId}`;
}

export async function getProgramRestartAt(programId: string): Promise<string | null> {
  return AsyncStorage.getItem(restartKey(programId));
}

export function filterLogsForProgramRun(
  restartAt: string | null,
  logs: SessionLog[]
): SessionLog[] {
  if (!restartAt) return logs;
  const cutoff = new Date(restartAt).getTime();
  return logs.filter((log) => new Date(log.completedAt).getTime() >= cutoff);
}

export async function filterLogsForProgram(
  programId: string,
  logs: SessionLog[]
): Promise<SessionLog[]> {
  const restartAt = await getProgramRestartAt(programId);
  return filterLogsForProgramRun(restartAt, logs);
}

export async function restartProgram(programId: string): Promise<void> {
  await AsyncStorage.setItem(restartKey(programId), new Date().toISOString());
  await AsyncStorage.removeItem(completeShownKey(programId));
}

export async function wasProgramCompleteCongratsShown(programId: string): Promise<boolean> {
  const value = await AsyncStorage.getItem(completeShownKey(programId));
  return value === '1';
}

export async function markProgramCompleteCongratsShown(programId: string): Promise<void> {
  await AsyncStorage.setItem(completeShownKey(programId), '1');
}
