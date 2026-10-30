import { useCallback, useRef, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { syncActiveProgramsFromLogs } from '../lib/activePrograms';
import {
  getHomeSessionCacheSnapshot,
  refreshHomeSessionCache,
  subscribeHomeSessionCache,
} from '../lib/homeSessionCache';
import { syncScheduledSessionsFromLogs } from '../lib/scheduledSessionsSync';
import type { ScheduledSession, SessionLog } from '../types';

const EMPTY_LOGS: SessionLog[] = [];
const EMPTY_SCHEDULED: ScheduledSession[] = [];

export function useHomeSessionCache() {
  const { user, updateUser } = useAuth();
  const lastRefreshAt = useRef(0);
  const snapshot = useSyncExternalStore(
    subscribeHomeSessionCache,
    getHomeSessionCacheSnapshot,
    getHomeSessionCacheSnapshot
  );

  const refresh = useCallback(() => {
    if (!user?.id) return;

    const now = Date.now();
    if (now - lastRefreshAt.current < 15_000) return;
    lastRefreshAt.current = now;

    void refreshHomeSessionCache(user.id).then(() => {
      const latest = getHomeSessionCacheSnapshot();
      if (latest.userId !== user.id) return;

      // Différer la sync pour laisser passer le catalogue (méthodes / explorer).
      setTimeout(() => {
        void syncActiveProgramsFromLogs(user, latest.logs, updateUser);
        void syncScheduledSessionsFromLogs(user.id, latest.scheduled, latest.logs).then(
          (doneIds) => {
            // Le cache mémoire garde le statut « planned » : sans ce
            // rafraîchissement, la séance réapparaît en retard jusqu'au
            // prochain focus.
            if (doneIds.length > 0) void refreshHomeSessionCache(user.id);
          }
        );
      }, 3000);
    });
  }, [updateUser, user]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  if (!user?.id || snapshot.userId !== user.id) {
    // Stable references: these arrays feed effect dependencies downstream, so a
    // fresh [] on every render would loop.
    return { sessionLogs: EMPTY_LOGS, scheduledSessions: EMPTY_SCHEDULED, isReady: false };
  }

  return {
    sessionLogs: snapshot.logs,
    scheduledSessions: snapshot.scheduled,
    isReady: snapshot.status === 'ready',
  };
}
