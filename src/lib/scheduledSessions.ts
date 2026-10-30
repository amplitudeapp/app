import type { ScheduledSession, SessionLog } from '../types';

export interface SplitScheduledSessions {
  /** Séances passées jamais réalisées, la plus récente en tête. */
  overdue: ScheduledSession[];
  /** Séances à venir, aujourd'hui compris, la plus proche en tête. */
  upcoming: ScheduledSession[];
}

export interface SplitOptions {
  /**
   * Au-delà de cet âge, une séance ratée sort de la liste. Sans valeur, rien
   * n'est écarté — c'est le calendrier, qui doit tout montrer.
   */
  maxOverdueDays?: number;
}

/** `YYYY-MM-DD` local, pour comparer des jours sans passer par les fuseaux. */
function toDayKey(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Écart en jours pleins entre deux `YYYY-MM-DD`, insensible aux heures d'été. */
function daysBetween(fromKey: string, toKey: string): number {
  const at = (key: string) => {
    const [year, month, day] = key.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((at(toKey) - at(fromKey)) / 86_400_000);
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
  now: Date = new Date(),
  options: SplitOptions = {}
): SplitScheduledSessions {
  const today = toDayKey(now);
  const planned = sessions.filter((session) => session.status === 'planned');
  const { maxOverdueDays } = options;

  const stillWorthShowing = (session: ScheduledSession) =>
    maxOverdueDays === undefined ||
    daysBetween(session.scheduledDate.slice(0, 10), today) <= maxOverdueDays;

  return {
    overdue: planned
      .filter((session) => session.scheduledDate.slice(0, 10) < today)
      .filter(stillWorthShowing)
      .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate)),
    upcoming: planned
      .filter((session) => session.scheduledDate.slice(0, 10) >= today)
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
  };
}

export interface ReconciledScheduledSessions {
  /** Séances planifiées que l'historique prouve réalisées. */
  doneIds: string[];
}

/**
 * Rapproche les séances planifiées de ce que le membre a réellement regardé.
 *
 * Une séance n'était marquée faite que si on la lançait depuis sa ligne de
 * planning : quelqu'un qui rattrapait le lendemain depuis le catalogue restait
 * relancé indéfiniment pour une séance déjà faite.
 *
 * Un visionnage ne valide qu'une seule séance planifiée. Sans cet appariement,
 * un échauffement programmé tous les lundis et fait une fois effacerait le mois
 * entier. D'où le parcours des plans du plus ancien au plus récent, chaque log
 * étant consommé une fois.
 */
export function reconcileScheduledSessions(
  sessions: ScheduledSession[],
  logs: SessionLog[]
): ReconciledScheduledSessions {
  const planned = sessions
    .filter((session) => session.status === 'planned')
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

  const available = logs
    .map((log) => ({ videoId: log.videoId, day: toDayKey(new Date(log.completedAt)) }))
    .sort((a, b) => a.day.localeCompare(b.day));

  const consumed = new Set<number>();
  const doneIds: string[] = [];

  for (const session of planned) {
    const plannedDay = session.scheduledDate.slice(0, 10);
    const match = available.findIndex(
      (log, index) =>
        !consumed.has(index) && log.videoId === session.videoId && log.day >= plannedDay
    );

    if (match !== -1) {
      consumed.add(match);
      doneIds.push(session.id);
    }
  }

  return { doneIds };
}
