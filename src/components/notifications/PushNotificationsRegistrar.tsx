import { useAuth } from '../../context/AuthContext';
import { usePushNotifications } from '../../hooks/usePushNotifications';

export function PushNotificationsRegistrar() {
  const { user, isAuthenticated } = useAuth();
  usePushNotifications(isAuthenticated ? user?.id : undefined);
  return null;
}
