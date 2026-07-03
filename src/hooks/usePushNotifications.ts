import { useCallback, useEffect, useRef } from 'react';
import { AppState, InteractionManager } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { syncPushTokenRegistration } from '../lib/pushToken';
import { resolveMethodHref } from '../navigation/methodNavigation';

export function usePushNotifications(userId?: string) {
  const router = useRouter();
  const lastRegisteredUserId = useRef<string | null>(null);

  const tryRegister = useCallback(async () => {
    if (!userId) return;

    const ok = await syncPushTokenRegistration().catch((error) => {
      console.warn('[Push] registration failed:', error);
      return false;
    });

    lastRegisteredUserId.current = ok ? userId : null;
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      lastRegisteredUserId.current = null;
      return;
    }

    if (lastRegisteredUserId.current === userId) return;

    const task = InteractionManager.runAfterInteractions(() => {
      void tryRegister();
    });

    return () => task.cancel();
  }, [userId, tryRegister]);

  useEffect(() => {
    if (!userId) return;

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void tryRegister();
      }
    });

    return () => sub.remove();
  }, [userId, tryRegister]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as {
        route?: string;
        method_id?: string;
        program_id?: string;
      };

      if (typeof data?.route === 'string') {
        router.push(data.route as never);
        return;
      }
      if (data?.method_id) {
        router.push(resolveMethodHref(data.method_id) as never);
        return;
      }
      if (data?.program_id) {
        router.push(`/program/${data.program_id}` as never);
      }
    });

    return () => sub.remove();
  }, [router]);
}
