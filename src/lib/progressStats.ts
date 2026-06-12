import { ProgressMeasurement } from '../types';

/** Dernière mesure enregistrée pour chaque type */
export function getLatestMeasurementsByType(
  measurements: ProgressMeasurement[]
): ProgressMeasurement[] {
  const byType = new Map<string, ProgressMeasurement>();
  const sorted = [...measurements].sort(
    (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
  );
  for (const m of sorted) {
    if (!byType.has(m.type)) byType.set(m.type, m);
  }
  return Array.from(byType.values());
}
