import { subMonths, subWeeks, subYears } from 'date-fns';
import type { ProgressMeasurement } from '../types';

export function filterMeasurementsByPeriod(
  measurements: ProgressMeasurement[],
  period: 'week' | 'month' | 'year'
): ProgressMeasurement[] {
  const now = new Date();
  const start =
    period === 'week'
      ? subWeeks(now, 1)
      : period === 'year'
        ? subYears(now, 1)
        : subMonths(now, 1);

  return measurements.filter((m) => new Date(m.recordedAt) >= start);
}
