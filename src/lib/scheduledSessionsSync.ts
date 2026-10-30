import { api } from '../services/api/client';
import { reconcileScheduledSessions } from './scheduledSessions';
import type { ScheduledSession, SessionLog } from '../types';

/**
 * Écrit en base les séances que l'historique prouve réalisées.
 *
 * Corriger seulement à l'affichage laisserait le calendrier en désaccord avec
 * l'accueil : la même séance y resterait « planifiée ». On persiste donc, une
 * fois, et le problème ne se repose plus.
 *
 * Effet de bord volontairement isolé ici : `scheduledSessions.ts` reste pur.
 */
export async function syncScheduledSessionsFromLogs(
  userId: string,
  sessions: ScheduledSession[],
  logs: SessionLog[]
): Promise<string[]> {
  const { doneIds } = reconcileScheduledSessions(sessions, logs);
  if (doneIds.length === 0) return [];

  const settled = await Promise.allSettled(
    doneIds.map((scheduledId) => api.sessions.completeScheduled(userId, scheduledId))
  );

  // Une séance qui n'a pas pu être marquée sera reprise au prochain passage :
  // la réconciliation est idempotente, inutile de faire échouer l'ensemble.
  return doneIds.filter((_, index) => settled[index].status === 'fulfilled');
}
