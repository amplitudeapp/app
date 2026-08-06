import { api } from '../services/api/client';
import type { ScheduledSession, SessionLog } from '../types';

/**
 * 'idle' means nothing has been loaded yet — it is NOT the same as "this user
 * has no session". Screens must tell them apart, otherwise the home tiles show
 * a confident 0 while the logs are still on their way.
 */
export type HomeSessionCacheStatus = 'idle' | 'loading' | 'ready';

type HomeSessionCache = {
  userId: string | null;
  logs: SessionLog[];
  scheduled: ScheduledSession[];
  status: HomeSessionCacheStatus;
};

const EMPTY_CACHE: HomeSessionCache = {
  userId: null,
  logs: [],
  scheduled: [],
  status: 'idle',
};

let cache: HomeSessionCache = EMPTY_CACHE;
const listeners = new Set<() => void>();

/** Guards against a slow response overwriting a fresher one. */
let requestSeq = 0;

// Bumped whenever a session is created/completed. Throttled read surfaces that
// don't subscribe to this store (e.g. the History tab) check this counter to
// bypass their own refetch throttle right after a completion.
let sessionsMutationCount = 0;

export function markSessionsMutated(): void {
  sessionsMutationCount += 1;
}

export function getSessionsMutationCount(): number {
  return sessionsMutationCount;
}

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
  requestSeq += 1;
  cache = EMPTY_CACHE;
  notify();
}

async function loadHomeSessionCache(userId: string): Promise<void> {
  const seq = ++requestSeq;

  if (cache.userId !== userId) {
    cache = { userId, logs: [], scheduled: [], status: 'loading' };
    notify();
  } else if (cache.status === 'idle') {
    cache = { ...cache, status: 'loading' };
    notify();
  }

  try {
    const [logs, scheduled] = await Promise.all([
      api.sessions.getLogs(userId),
      api.sessions.getScheduled(userId),
    ]);

    // A newer request started while this one was in flight — its result wins.
    if (seq !== requestSeq) return;

    cache = { userId, logs, scheduled, status: 'ready' };
    notify();
  } catch (error) {
    console.warn('[home] failed to load the session cache', error);
    if (seq !== requestSeq) return;

    // Never replace data we already have with nothing. Without data we go back
    // to 'idle' so the screen keeps showing a placeholder and retries on focus.
    cache = { ...cache, status: cache.status === 'ready' ? 'ready' : 'idle' };
    notify();
  }
}

/** Précharge séances + calendrier pour affichage instantané de l'accueil. */
export async function prefetchHomeSessionCache(userId: string): Promise<void> {
  return loadHomeSessionCache(userId);
}

export async function refreshHomeSessionCache(userId: string): Promise<void> {
  return loadHomeSessionCache(userId);
}
