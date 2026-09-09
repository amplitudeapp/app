import type { ScheduledSession } from '../types';

export interface SplitScheduledSessions {
  /** Séances passées jamais réalisées, la plus récente en tête. */
  overdue: ScheduledSession[];
  /** Séances à venir, aujourd'hui compris, la plus proche en tête. */
  upcoming: ScheduledSession[];
}

/** `YYYY-MM-DD` local, pour comparer des jours sans passer par les fuseaux. */
function toDayKey(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Sépare les séances planifiées en « en retard » et « à venir ».
 *
 * L'accueil triait toutes les séances par date croissante et gardait les
 * premières : un membre ayant planifié en juillet voyait juillet indéfiniment,
 * jamais la séance de la semaine suivante. Les deux groupes sont désormais
 * distincts, et une séance du jour compte comme à venir — elle peut encore
 * être faite.
 */
export function splitScheduledSessions(
  sessions: ScheduledSession[],
  now: Date = new Date()
): SplitScheduledSessions {
  const today = toDayKey(now);
  const planned = sessions.filter((session) => session.status === 'planned');

  return {
    overdue: planned
      .filter((session) => session.scheduledDate.slice(0, 10) < today)
      .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate)),
    upcoming: planned
      .filter((session) => session.scheduledDate.slice(0, 10) >= today)
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
  };
}
