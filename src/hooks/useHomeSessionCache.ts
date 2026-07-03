import { useCallback, useRef, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { syncActiveProgramsFromLogs } from '../lib/activePrograms';
import {
  getHomeSessionCacheSnapshot,
  refreshHomeSessionCache,
  subscribeHomeSessionCache,
} from '../lib/homeSessionCache';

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
      }, 3000);
    });
  }, [updateUser, user]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  if (!user?.id || snapshot.userId !== user.id) {
    return { sessionLogs: [] as typeof snapshot.logs, scheduledSessions: [] as typeof snapshot.scheduled };
  }

  return {
    sessionLogs: snapshot.logs,
    scheduledSessions: snapshot.scheduled,
  };
}
