import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { NotificationPreferences } from '../../types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export const notificationService = {
  async requestPermissions(): Promise<boolean> {
    const { status: existing } = await Notifications.getPermissionsAsync();
    if (existing === 'granted') return true;

    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  },

  async scheduleSessionReminder(prefs: NotificationPreferences): Promise<string | null> {
    if (!prefs.sessionReminders) return null;

    const [hours, minutes] = prefs.reminderTime.split(':').map(Number);

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Amplitude',
        body: 'Votre séance de la semaine vous attend. La régularité crée la progression.',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: 2,
        hour: hours,
        minute: minutes,
      },
    });

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('sessions', {
        name: 'Rappels de séances',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    return id;
  },

  async cancelAll(): Promise<void> {
    await Notifications.cancelAllScheduledNotificationsAsync();
  },
};
