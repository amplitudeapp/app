import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { ScheduledSession } from '../types';

const PLANNED_PREFIX = 'planned-session-';
const REMINDER_HOUR = 9;
const REMINDER_MINUTE = 0;

export function plannedSessionNotificationId(sessionId: string) {
  return `${PLANNED_PREFIX}${sessionId}`;
}

function getReminderDate(scheduledDate: string): Date | null {
  const [year, month, day] = scheduledDate.split('-').map(Number);
  if (!year || !month || !day) return null;

  const trigger = new Date(year, month - 1, day, REMINDER_HOUR, REMINDER_MINUTE, 0, 0);
  if (trigger.getTime() <= Date.now()) return null;
  return trigger;
}

async function ensureSessionReminderChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('sessions', {
      name: 'Rappels de séances',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
}

export async function schedulePlannedSessionReminder(
  session: Pick<ScheduledSession, 'id' | 'scheduledDate' | 'videoTitle'>,
  copy: { title: string; body: string }
): Promise<void> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;

  const triggerDate = getReminderDate(session.scheduledDate);
  if (!triggerDate) return;

  await ensureSessionReminderChannel();
  const identifier = plannedSessionNotificationId(session.id);
  await Notifications.cancelScheduledNotificationAsync(identifier);

  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title: copy.title,
      body: copy.body,
      sound: true,
      data: {
        route: '/(tabs)/calendar',
        scheduled_session_id: session.id,
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: triggerDate,
      channelId: 'sessions',
    },
  });
}

export async function cancelPlannedSessionReminder(sessionId: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(plannedSessionNotificationId(sessionId));
}

export async function syncPlannedSessionReminders(
  sessions: ScheduledSession[],
  options: {
    enabled: boolean;
    copy: { title: string; bodyFor: (title: string) => string; bodyFallback: string };
  }
): Promise<void> {
  const planned = sessions.filter((session) => session.status === 'planned');
  const plannedIds = new Set(planned.map((session) => session.id));

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((notification) => notification.identifier?.startsWith(PLANNED_PREFIX))
      .filter((notification) => {
        const sessionId = notification.identifier!.slice(PLANNED_PREFIX.length);
        return !plannedIds.has(sessionId);
      })
      .map((notification) =>
        Notifications.cancelScheduledNotificationAsync(notification.identifier!)
      )
  );

  if (!options.enabled) {
    await Promise.all(planned.map((session) => cancelPlannedSessionReminder(session.id)));
    return;
  }

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;

  await Promise.all(
    planned.map((session) =>
      schedulePlannedSessionReminder(session, {
        title: options.copy.title,
        body: session.videoTitle
          ? options.copy.bodyFor(session.videoTitle)
          : options.copy.bodyFallback,
      })
    )
  );
}
