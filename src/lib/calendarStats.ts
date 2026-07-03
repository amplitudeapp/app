import {
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isWithinInterval,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns';
import { SessionLog } from '../types';

export function sessionsInWeek(logs: SessionLog[], reference = new Date()): number {
  const start = startOfWeek(reference, { weekStartsOn: 1 });
  const end = endOfWeek(reference, { weekStartsOn: 1 });
  return logs.filter((log) =>
    isWithinInterval(new Date(log.completedAt), { start, end })
  ).length;
}

export function sessionsInMonth(logs: SessionLog[], reference = new Date()): number {
  const start = startOfMonth(reference);
  const end = endOfMonth(reference);
  return logs.filter((log) =>
    isWithinInterval(new Date(log.completedAt), { start, end })
  ).length;
}

export function sessionStreak(logs: SessionLog[]): number {
  if (logs.length === 0) return 0;

  const daysWithSessions = new Set(
    logs.map((log) => format(new Date(log.completedAt), 'yyyy-MM-dd'))
  );

  let streak = 0;
  let cursor = new Date();

  while (daysWithSessions.has(format(cursor, 'yyyy-MM-dd'))) {
    streak += 1;
    cursor = subDays(cursor, 1);
  }

  return streak;
}

export function hasCompletedSessionOnDate(logs: SessionLog[], date: Date): boolean {
  return logs.some((log) => isSameDay(new Date(log.completedAt), date));
}
