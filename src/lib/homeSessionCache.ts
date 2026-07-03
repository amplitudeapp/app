import { api } from '../services/api/client';
import type { ScheduledSession, SessionLog } from '../types';

type HomeSessionCache = {
  userId: string | null;
  logs: SessionLog[];
  scheduled: ScheduledSession[];
};

let cache: HomeSessionCache = { userId: null, logs: [], scheduled: [] };
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

export function subscribeHomeSessionCache(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getHomeSessionCacheSnapshot(): HomeSessionCache {
  return cache;
}

export function clearHomeSessionCache() {
  cache = { userId: null, logs: [], scheduled: [] };
  notify();
}

/** Précharge séances + calendrier pour affichage instantané de l'accueil. */
export async function prefetchHomeSessionCache(userId: string): Promise<void> {
  try {
    const [logs, scheduled] = await Promise.all([
      api.sessions.getLogs(userId),
      api.sessions.getScheduled(userId),
    ]);
    cache = { userId, logs, scheduled };
    notify();
  } catch {
    // ignore — l'écran fera un refresh silencieux
  }
}

export async function refreshHomeSessionCache(userId: string): Promise<void> {
  try {
    const [logs, scheduled] = await Promise.all([
      api.sessions.getLogs(userId),
      api.sessions.getScheduled(userId),
    ]);
    cache = { userId, logs, scheduled };
    notify();
  } catch {
    // Conserver le cache existant
  }
}
