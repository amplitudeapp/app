import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Alert,
  Platform,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../src/components/ui/Button';
import { Card } from '../src/components/ui/Card';
import { ScreenHeader } from '../src/components/ui/ScreenHeader';
import { TextField } from '../src/components/ui/TextField';
import { KeyboardDismissAccessory } from '../src/components/ui/KeyboardDismissToolbar';
import { useAuth } from '../src/context/AuthContext';
import { api } from '../src/services/api/client';
import { getAuthErrorMessage } from '../src/lib/authErrors';
import { healthService, isExpoGo, hasAppleHealthNativeModule } from '../src/services/health';
import type { NotificationPreferences } from '../src/types';
import { spacing, radius, typography} from '../src/theme';
import { AppColors } from '../src/theme/colors';
import type { AppShadows } from '../src/theme/shadows';
import { useThemedStyles } from '../src/hooks/useThemedStyles';
import { useTheme } from '../src/context/ThemeContext';
import { useTranslation } from '../src/context/LocaleContext';
import { notificationService } from '../src/services/notifications';
import { syncPushTokenRegistration } from '../src/lib/pushToken';
import {
  syncPlannedSessionReminders,
} from '../src/lib/scheduledSessionReminders';
import { format } from 'date-fns';
import { ProfileAvatarPicker } from '../src/components/profile/ProfileAvatarPicker';
import { uploadProfileAvatar } from '../src/lib/profileAvatarUpload';
import type { AppLocale } from '../src/i18n';
import type { ExperienceLevel } from '../src/types';

const MIN_PASSWORD_LENGTH = 6;

const DEFAULT_NOTIF_PREFS: NotificationPreferences = {
  sessionReminders: true,
  weeklyRecap: true,
  communityUpdates: true,
  programUpdates: true,
  methodReminders: true,
  premiumPrompts: true,
  reminderTime: '18:00',
};

export default function SettingsScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors, isDark, setMode } = useTheme();
  const { t, locale, setLocale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updateUser, refreshUser, isPremium, logout } = useAuth();

  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [healthConnected, setHealthConnected] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(DEFAULT_NOTIF_PREFS);
  const [shareStats, setShareStats] = useState(user?.shareStatsCommunity ?? false);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    user?.experienceLevel ?? 'beginner'
  );
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName);
      setLastName(user.lastName);
      setEmail(user.email);
      setShareStats(user.shareStatsCommunity ?? false);
      setExperienceLevel(user.experienceLevel ?? 'beginner');
    }
  }, [user]);

  useEffect(() => {
    api.notifications.getPreferences().then(setNotifPrefs).catch(() => {});
  }, []);

  useEffect(() => {
    healthService.getConnectionStatus().then((status) => {
      setHealthConnected(status.appleHealthConnected || status.googleFitConnected);
    }).catch(() => {});
  }, []);

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      await updateUser({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        experienceLevel,
      });
      Alert.alert(t('common.saved'), t('auth.profileUpdated'));
    } catch (e) {
      Alert.alert(t('common.error'), getAuthErrorMessage(e, t));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarChange = async (uri: string | null) => {
    if (!user?.id || !uri || uri.startsWith('http')) return;

    setAvatarUploading(true);
    try {
      const avatarUrl = await uploadProfileAvatar(user.id, uri);
      await updateUser({ avatarUrl });
    } catch (e) {
      Alert.alert(t('common.error'), getAuthErrorMessage(e, t));
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSaveEmail = async () => {
    if (!email.trim()) {
      Alert.alert(t('auth.emailRequired'), t('auth.emailInvalid'));
      return;
    }
    setSavingEmail(true);
    try {
      await api.auth.updateEmail(email.trim(), user?.id);
      await refreshUser();
      Alert.alert(t('auth.emailUpdated'), t('auth.emailUpdatedHint'));
    } catch (e) {
      Alert.alert(t('common.error'), getAuthErrorMessage(e, t));
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSavePassword = async () => {
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      Alert.alert(t('auth.password'), t('auth.passwordMin', { count: MIN_PASSWORD_LENGTH }));
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert(t('auth.password'), t('auth.passwordMismatch'));
      return;
    }
    setSavingPassword(true);
    try {
      await api.auth.updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert(t('common.saved'), t('auth.passwordUpdated'));
    } catch (e) {
      Alert.alert(t('common.error'), getAuthErrorMessage(e, t));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleHealthSync = async (value: boolean) => {
    if (Platform.OS === 'android') {
      Alert.alert(t('settings.healthGoogleTitle'), t('onboarding.healthAndroidSoon'));
      return;
    }

    if (!value) {
      await healthService.setSyncEnabled(false);
      setHealthConnected(false);
      return;
    }

    if (Platform.OS === 'ios' && isExpoGo()) {
      Alert.alert(t('settings.healthUnavailableTitle'), t('settings.healthUnavailableBody'));
      setHealthConnected(false);
      return;
    }

    if (Platform.OS === 'ios' && !hasAppleHealthNativeModule()) {
      Alert.alert(t('settings.healthNativeMissingTitle'), t('settings.healthNativeMissingBody'));
      setHealthConnected(false);
      return;
    }

    const granted = await healthService.requestPermissions();
    if (granted.granted) {
      setHealthConnected(true);
      Alert.alert(t('settings.healthConnectedTitle'), t('settings.healthConnectedBody'));
      return;
    }

    setHealthConnected(false);
    if (granted.error === 'NATIVE_MODULE_MISSING') {
      Alert.alert(t('settings.healthNativeMissingTitle'), t('settings.healthNativeMissingBody'));
      return;
    }

    const authFailed =
      granted.error?.includes('HealthKit authorization') ||
      granted.error?.includes('HealthKit data is not available') ||
      granted.error === 'HEALTHKIT_INIT_FAILED' ||
      granted.error === 'HEALTHKIT_UNAVAILABLE';

    if (authFailed) {
      Alert.alert(
        t('settings.healthInitFailedTitle'),
        t('settings.healthInitFailedBody'),
        [
          { text: t('common.close'), style: 'cancel' },
          { text: t('settings.openAppSettings'), onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }

    Alert.alert(t('settings.healthDeniedTitle'), t('settings.healthDeniedBody'));
  };

  const handleShareStatsToggle = async (value: boolean) => {
    setShareStats(value);
    try {
      await updateUser({ shareStatsCommunity: value });
      if (value) {
        Alert.alert(t('settings.shareStatsEnabledTitle'), t('settings.shareStatsEnabledBody'));
      }
    } catch (e) {
      setShareStats(!value);
      Alert.alert(t('common.error'), getAuthErrorMessage(e, t));
    }
  };

  const handleNotifPrefToggle = async (key: keyof NotificationPreferences, value: boolean) => {
    const previous = notifPrefs;
    setNotifPrefs({ ...previous, [key]: value });
    if (value) {
      const granted = await notificationService.requestPermissions();
      if (granted) {
        await syncPushTokenRegistration();
      }
    }
    try {
      await api.notifications.savePreferences({ ...previous, [key]: value });
      if (key === 'sessionReminders' && user?.id) {
        const upcoming = await api.sessions.getScheduled(user.id, {
          from: format(new Date(), 'yyyy-MM-dd'),
        });
        await syncPlannedSessionReminders(upcoming, {
          enabled: value,
          copy: {
            title: t('calendar.plannedSessionNotifTitle'),
            bodyFor: (title) => t('calendar.plannedSessionNotifBody', { title }),
            bodyFallback: t('calendar.plannedSessionNotifBodyFallback'),
          },
        });
      }
    } catch {
      setNotifPrefs(previous);
      Alert.alert(t('common.error'), t('settings.notifSaveError'));
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(t('settings.deleteAccountConfirmTitle'), t('settings.deleteAccountConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.deleteAccountConfirmButton'),
        style: 'destructive',
        onPress: () => {
          Alert.alert(t('settings.deleteAccountConfirmTitle'), t('settings.deleteAccountHint'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('settings.deleteAccountConfirmButton'),
              style: 'destructive',
              onPress: async () => {
                setDeletingAccount(true);
                try {
                  await api.auth.deleteAccount();
                  Alert.alert(t('settings.deleteAccountSuccess'));
                  await logout();
                } catch (e) {
                  Alert.alert(t('common.error'), t('settings.deleteAccountError'));
                } finally {
                  setDeletingAccount(false);
                }
              },
            },
          ]);
        },
      },
    ]);
  };

  return (
    <>
      <KeyboardDismissAccessory />
      <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingBottom: insets.bottom + spacing.xxl,
        paddingHorizontal: spacing.lg,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <TouchableOpacity onPress={() => router.back()} style={styles.back}>
        <View style={styles.backCircle}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </View>
      </TouchableOpacity>

      <ScreenHeader title={t('settings.title')} large />

      <Text style={styles.sectionTitle}>{t('settings.healthSection')}</Text>
      <Card elevated style={styles.section}>
        <View style={styles.healthHeader}>
          <View style={styles.healthIcon}>
            <Ionicons
              name={Platform.OS === 'ios' ? 'heart' : 'fitness-outline'}
              size={24}
              color={colors.accentText}
            />
          </View>
          <View style={styles.healthText}>
            <Text style={styles.healthTitle}>
              {Platform.OS === 'ios' ? t('settings.healthAppleTitle') : t('settings.healthGoogleTitle')}
            </Text>
            <Text style={styles.healthSub}>
              {Platform.OS === 'android'
                ? t('onboarding.healthAndroidSoon')
                : healthConnected
                  ? t('settings.healthConnected')
                  : t('settings.healthSyncSub')}
            </Text>
          </View>
        </View>
        {Platform.OS === 'ios' ? (
          <Button
            title={healthConnected ? t('settings.healthDisconnect') : t('settings.healthConnect')}
            onPress={() => handleHealthSync(!healthConnected)}
            variant={healthConnected ? 'secondary' : 'primary'}
            fullWidth
          />
        ) : null}
      </Card>

      <Text style={styles.sectionTitle}>{t('settings.profile')}</Text>
      <Card elevated style={styles.section}>
        <ProfileAvatarPicker
          firstName={firstName || user?.firstName}
          avatarUri={user?.avatarUrl ?? null}
          onChange={handleAvatarChange}
          loading={avatarUploading}
        />
        <Text style={styles.inlineLabel}>{t('settings.experienceLevel')}</Text>
        <View style={styles.levelRow}>
          {(['beginner', 'intermediate', 'expert'] as ExperienceLevel[]).map((level) => (
            <TouchableOpacity
              key={level}
              style={[styles.levelChip, experienceLevel === level && styles.levelChipActive]}
              onPress={() => setExperienceLevel(level)}
            >
              <Text style={[styles.levelChipText, experienceLevel === level && styles.levelChipTextActive]}>
                {level === 'beginner'
                  ? t('settings.levelBeginner')
                  : level === 'intermediate'
                    ? t('settings.levelIntermediate')
                    : t('settings.levelExpert')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextField
          label={t('auth.firstName')}
          value={firstName}
          onChangeText={setFirstName}
          placeholder={t('auth.firstName')}
        />
        <TextField
          label={t('auth.lastName')}
          value={lastName}
          onChangeText={setLastName}
          placeholder={t('auth.lastName')}
        />
        <Button title={t('settings.saveProfile')} onPress={handleSaveProfile} loading={savingProfile} fullWidth />
      </Card>

      <Text style={styles.sectionTitle}>{t('settings.email')}</Text>
      <Card elevated style={styles.section}>
        <TextField
          label={t('settings.emailAddress')}
          icon="mail-outline"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder={t('auth.emailPlaceholder')}
        />
        <Button title={t('settings.updateEmail')} onPress={handleSaveEmail} loading={savingEmail} variant="secondary" fullWidth />
      </Card>

      <Text style={styles.sectionTitle}>{t('settings.password')}</Text>
      <Card elevated style={styles.section}>
        <TextField
          label={t('settings.newPassword')}
          icon="lock-closed-outline"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          placeholder={t('auth.passwordMinLabel', { count: MIN_PASSWORD_LENGTH })}
        />
        <TextField
          label={t('auth.confirmPassword')}
          icon="lock-closed-outline"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          placeholder={t('auth.confirmPasswordPlaceholder')}
        />
        <Button title={t('settings.updatePassword')} onPress={handleSavePassword} loading={savingPassword} variant="secondary" fullWidth />
      </Card>

      <Text style={styles.sectionTitle}>{t('settings.preferences')}</Text>
      <Card elevated style={styles.section}>
        <Text style={styles.inlineLabel}>{t('settings.language')}</Text>
        <View style={styles.languageRow}>
          {(['fr', 'en'] as AppLocale[]).map((code) => (
            <TouchableOpacity
              key={code}
              style={[styles.languageBtn, locale === code && styles.languageBtnActive]}
              onPress={() => setLocale(code)}
            >
              <Text style={[styles.languageBtnText, locale === code && styles.languageBtnTextActive]}>
                {code === 'fr' ? t('settings.languageFr') : t('settings.languageEn')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={[styles.switchRow, styles.switchRowBorder]}>
          <View style={styles.switchRowText}>
            <Text style={styles.switchTitle}>{t('settings.darkMode')}</Text>
            <Text style={styles.switchSub}>
              {isDark ? t('settings.darkOn') : t('settings.darkOff')}
            </Text>
          </View>
          <Switch
            value={isDark}
            onValueChange={(value) => setMode(value ? 'dark' : 'light')}
            trackColor={{ false: colors.surfaceMuted, true: colors.accentSubtle }}
            thumbColor={isDark ? colors.accent : colors.textMuted}
          />
        </View>
        {isPremium ? (
          <View style={[styles.switchRow, styles.switchRowBorder]}>
            <View style={styles.switchRowText}>
              <Text style={styles.switchTitle}>{t('settings.shareStats')}</Text>
              <Text style={styles.switchSub}>{t('settings.shareStatsSub')}</Text>
            </View>
            <Switch
              value={shareStats}
              onValueChange={handleShareStatsToggle}
              trackColor={{ false: colors.surfaceMuted, true: colors.accentSubtle }}
              thumbColor={shareStats ? colors.accent : colors.textMuted}
            />
          </View>
        ) : null}
      </Card>

      <Text style={styles.sectionTitle}>{t('settings.notificationsSection')}</Text>
      <Card elevated style={styles.section}>
        <View style={[styles.switchRow, styles.switchRowBorder]}>
          <View style={styles.switchRowText}>
            <Text style={styles.switchTitle}>{t('settings.sessionReminders')}</Text>
            <Text style={styles.switchSub}>{t('settings.sessionRemindersSub')}</Text>
          </View>
          <Switch
            value={notifPrefs.sessionReminders}
            onValueChange={(value) => handleNotifPrefToggle('sessionReminders', value)}
            trackColor={{ false: colors.surfaceMuted, true: colors.accentSubtle }}
            thumbColor={notifPrefs.sessionReminders ? colors.accent : colors.textMuted}
          />
        </View>
        <View style={[styles.switchRow, styles.switchRowBorder]}>
          <View style={styles.switchRowText}>
            <Text style={styles.switchTitle}>{t('settings.communityUpdates')}</Text>
            <Text style={styles.switchSub}>{t('settings.communityUpdatesSub')}</Text>
          </View>
          <Switch
            value={notifPrefs.communityUpdates}
            onValueChange={(value) => handleNotifPrefToggle('communityUpdates', value)}
            trackColor={{ false: colors.surfaceMuted, true: colors.accentSubtle }}
            thumbColor={notifPrefs.communityUpdates ? colors.accent : colors.textMuted}
          />
        </View>
        {isPremium ? (
          <>
            <View style={[styles.switchRow, styles.switchRowBorder]}>
              <View style={styles.switchRowText}>
                <Text style={styles.switchTitle}>{t('settings.programUpdates')}</Text>
                <Text style={styles.switchSub}>{t('settings.programUpdatesSub')}</Text>
              </View>
              <Switch
                value={notifPrefs.programUpdates}
                onValueChange={(value) => handleNotifPrefToggle('programUpdates', value)}
                trackColor={{ false: colors.surfaceMuted, true: colors.accentSubtle }}
                thumbColor={notifPrefs.programUpdates ? colors.accent : colors.textMuted}
              />
            </View>
            <View style={styles.switchRow}>
              <View style={styles.switchRowText}>
                <Text style={styles.switchTitle}>{t('settings.methodReminders')}</Text>
                <Text style={styles.switchSub}>{t('settings.methodRemindersSub')}</Text>
              </View>
              <Switch
                value={notifPrefs.methodReminders}
                onValueChange={(value) => handleNotifPrefToggle('methodReminders', value)}
                trackColor={{ false: colors.surfaceMuted, true: colors.accentSubtle }}
                thumbColor={notifPrefs.methodReminders ? colors.accent : colors.textMuted}
              />
            </View>
          </>
        ) : null}
      </Card>

      <Text style={styles.sectionTitle}>{t('settings.accountSection')}</Text>
      <Card elevated style={styles.section}>
        <TouchableOpacity
          style={styles.linkRow}
          onPress={() => router.push('/privacy-policy')}
          accessibilityRole="button"
        >
          <Ionicons name="document-text-outline" size={22} color={colors.accentText} />
          <Text style={styles.linkRowText}>{t('settings.privacyPolicy')}</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>
        <View style={styles.linkRowDivider} />
        <Text style={styles.deleteHint}>{t('settings.deleteAccountHint')}</Text>
        <Button
          title={t('settings.deleteAccount')}
          onPress={handleDeleteAccount}
          loading={deletingAccount}
          variant="secondary"
          fullWidth
          style={styles.deleteButton}
        />
      </Card>
    </ScrollView>
    </>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  back: { marginBottom: spacing.md },
  backCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  sectionTitle: {
    ...typography.label,
    color: colors.textMuted,
    marginBottom: spacing.sm,
    marginTop: spacing.sm,
  },
  section: { marginBottom: spacing.md, gap: spacing.xs },
  healthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  healthIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.accentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  healthText: { flex: 1 },
  healthTitle: { ...typography.label, color: colors.text, fontFamily: 'Satoshi-Bold' },
  healthSub: { ...typography.bodySmall, color: colors.textMuted, marginTop: 4 },
  inlineLabel: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  levelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  levelChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  levelChipActive: {
    borderColor: colors.accentText,
    backgroundColor: colors.accentSubtle,
  },
  levelChipText: {
    ...typography.label,
    color: colors.textSecondary,
    fontSize: 13,
  },
  levelChipTextActive: {
    color: colors.text,
    fontFamily: 'Satoshi-Bold',
  },
  languageRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  languageBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
  },
  languageBtnActive: {
    backgroundColor: colors.accentSubtle,
    borderColor: colors.accentText,
  },
  languageBtnText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  languageBtnTextActive: {
    color: colors.text,
    fontFamily: 'Satoshi-Bold',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  switchRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
  },
  switchRowText: { flex: 1, paddingRight: spacing.md },
  switchTitle: { ...typography.label, color: colors.text },
  switchSub: { ...typography.bodySmall, color: colors.textMuted, marginTop: 2 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  linkRowText: {
    ...typography.label,
    color: colors.text,
    flex: 1,
  },
  linkRowDivider: {
    height: 1,
    backgroundColor: colors.borderSubtle,
    marginVertical: spacing.sm,
  },
  deleteHint: {
    ...typography.bodySmall,
    color: colors.textMuted,
    marginBottom: spacing.sm,
    lineHeight: 20,
  },
  deleteButton: {
    borderColor: colors.error,
  },
  });
}
