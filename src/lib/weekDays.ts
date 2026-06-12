import { addDays, format, isSameDay, startOfWeek } from 'date-fns';
import { SessionLog } from '../types';

export const WEEK_DAY_LABELS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const;

/** Semaine courante du lundi au dimanche */
export function getCurrentWeekDays(): Date[] {
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function getTodayWeekIndex(weekDays: Date[]): number {
  const today = new Date();
  const idx = weekDays.findIndex((d) => isSameDay(d, today));
  return idx >= 0 ? idx : 0;
}

export function dateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function groupLogsByDate(logs: SessionLog[]): Map<string, SessionLog[]> {
  const map = new Map<string, SessionLog[]>();
  for (const log of logs) {
    const key = dateKey(new Date(log.completedAt));
    const existing = map.get(key) ?? [];
    existing.push(log);
    map.set(key, existing);
  }
  for (const [, dayLogs] of map) {
    dayLogs.sort(
      (a, b) =>
        new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );
  }
  return map;
}
