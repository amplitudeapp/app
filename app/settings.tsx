import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../src/components/ui/Button';
import { Card } from '../src/components/ui/Card';
import { ScreenHeader } from '../src/components/ui/ScreenHeader';
import { TextField } from '../src/components/ui/TextField';
import { useAuth } from '../src/context/AuthContext';
import { api } from '../src/services/api/client';
import { getAuthErrorMessage } from '../src/lib/authErrors';
import { healthService } from '../src/services/health';
import { notificationService } from '../src/services/notifications';
import { spacing, radius, typography} from '../src/theme';
import { AppColors } from '../src/theme/colors';
import type { AppShadows } from '../src/theme/shadows';
import { useThemedStyles } from '../src/hooks/useThemedStyles';
import { useTheme } from '../src/context/ThemeContext';
import { useTranslation } from '../src/context/LocaleContext';
import type { AppLocale } from '../src/i18n';

const MIN_PASSWORD_LENGTH = 6;

export default function SettingsScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors, isDark, setMode } = useTheme();
  const { t, locale, setLocale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, updateUser, refreshUser } = useAuth();

  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [healthConnected, setHealthConnected] = useState(false);
  const [notifEnabled, setNotifEnabled] = useState(true);
  const [shareStats, setShareStats] = useState(user?.shareStatsCommunity ?? false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName);
      setLastName(user.lastName);
      setEmail(user.email);
      setShareStats(user.shareStatsCommunity ?? false);
    }
  }, [user]);

  useEffect(() => {
    api.notifications.getPreferences().then((prefs) => {
      setNotifEnabled(prefs.sessionReminders);
    }).catch(() => {});
  }, []);

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      await updateUser({ firstName: firstName.trim(), lastName: lastName.trim() });
      Alert.alert(t('common.saved'), t('auth.profileUpdated'));
    } catch (e) {
      Alert.alert(t('common.error'), getAuthErrorMessage(e, t));
    } finally {
      setSavingProfile(false);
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

  const handleHealthSync = async () => {
    const granted = await healthService.requestPermissions();
    setHealthConnected(granted);
  };

  const handleShareStatsToggle = async (value: boolean) => {
    setShareStats(value);
    try {
      await updateUser({ shareStatsCommunity: value });
    } catch (e) {
      setShareStats(!value);
      Alert.alert(t('common.error'), getAuthErrorMessage(e, t));
    }
  };

  const handleNotifToggle = async (value: boolean) => {
    setNotifEnabled(value);
    if (value) await notificationService.requestPermissions();
    try {
      const prefs = await api.notifications.getPreferences();
      await api.notifications.savePreferences({ ...prefs, sessionReminders: value });
    } catch {
      // ignore if prefs not loaded yet
    }
  };

  return (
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

      <Text style={styles.sectionTitle}>{t('settings.profile')}</Text>
      <Card elevated style={styles.section}>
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
        <View style={[styles.switchRow, styles.switchRowBorder]}>
          <View style={styles.switchRowText}>
            <Text style={styles.switchTitle}>{t('settings.healthSync')}</Text>
            <Text style={styles.switchSub}>{t('settings.healthSyncSub')}</Text>
          </View>
          <Switch
            value={healthConnected}
            onValueChange={() => handleHealthSync()}
            trackColor={{ false: colors.surfaceMuted, true: colors.accentSubtle }}
            thumbColor={healthConnected ? colors.accent : colors.textMuted}
          />
        </View>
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
        <View style={[styles.switchRow, styles.switchRowBorder]}>
          <View style={styles.switchRowText}>
            <Text style={styles.switchTitle}>{t('settings.sessionReminders')}</Text>
            <Text style={styles.switchSub}>{t('settings.sessionRemindersSub')}</Text>
          </View>
          <Switch
            value={notifEnabled}
            onValueChange={handleNotifToggle}
            trackColor={{ false: colors.surfaceMuted, true: colors.accentSubtle }}
            thumbColor={notifEnabled ? colors.accent : colors.textMuted}
          />
        </View>
      </Card>
    </ScrollView>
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
  inlineLabel: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.sm,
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
    borderColor: colors.accent,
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
  });
}
