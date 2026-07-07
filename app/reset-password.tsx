import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../src/components/ui/Button';
import { TextField } from '../src/components/ui/TextField';
import { AuthFormLayout } from '../src/components/auth/AuthFormLayout';
import { getAuthErrorMessage } from '../src/lib/authErrors';
import { api } from '../src/services/api/client';
import { spacing, radius, typography } from '../src/theme';
import { AppColors, colorsDark } from '../src/theme/colors';
import type { AppShadows } from '../src/theme/shadows';
import { shadowsDark } from '../src/theme/shadows';
import { useTranslation } from '../src/context/LocaleContext';

const MIN_PASSWORD_LENGTH = 6;
const authColors = colorsDark;
const authShadows = shadowsDark;
const styles = createStyles(authColors, authShadows);

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { email: emailParam } = useLocalSearchParams<{ email?: string }>();
  const emailFromRoute = typeof emailParam === 'string' ? emailParam.trim() : '';

  const [resetEmail, setResetEmail] = useState(emailFromRoute);
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (emailFromRoute) {
      setResetEmail(emailFromRoute);
    }
  }, [emailFromRoute]);

  const handleSavePassword = async () => {
    const email = resetEmail.trim().toLowerCase();
    const code = otpCode.trim();

    if (!email || !code || !password || !confirmPassword) {
      setError(t('auth.fillAllFields'));
      return;
    }
    if (code.length < 6) {
      setError(t('auth.resetOtpRequired'));
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t('auth.passwordMin', { count: MIN_PASSWORD_LENGTH }));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.passwordMismatch'));
      return;
    }

    setLoading(true);
    setError('');
    try {
      await api.auth.completePasswordResetWithOtp(email, code, password);
      router.replace('/(auth)/login');
    } catch (e) {
      setError(getAuthErrorMessage(e, t));
    } finally {
      setLoading(false);
    }
  };

  const subtitle = resetEmail
    ? t('auth.resetOtpSubtitle', { email: resetEmail })
    : t('auth.resetOtpSubtitleNoEmail');

  return (
    <AuthFormLayout
      footer={
        <>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            title={t('auth.resetPasswordSave')}
            onPress={handleSavePassword}
            loading={loading}
            fullWidth
          />
        </>
      }
    >
      <TouchableOpacity
        onPress={() => router.replace('/(auth)/login')}
        style={styles.back}
        accessibilityLabel={t('common.back')}
      >
        <View style={styles.backCircle}>
          <Ionicons name="arrow-back" size={22} color={authColors.text} />
        </View>
      </TouchableOpacity>

      <Text style={styles.title} accessibilityRole="header">
        {t('auth.resetPasswordTitle')}
      </Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
      <Text style={styles.hint}>{t('auth.resetOtpInstructions')}</Text>

      <View style={styles.form}>
        <TextField
          label={t('auth.email')}
          icon="mail-outline"
          value={resetEmail}
          onChangeText={setResetEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          placeholder={t('auth.emailPlaceholder')}
          editable={!emailFromRoute}
        />
        <TextField
          label={t('auth.resetOtpLabel')}
          icon="key-outline"
          value={otpCode}
          onChangeText={setOtpCode}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          placeholder="123456"
          maxLength={8}
        />
        <TextField
          label={t('auth.password')}
          icon="lock-closed-outline"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          placeholder="••••••••"
        />
        <TextField
          label={t('auth.confirmPassword')}
          icon="lock-closed-outline"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoComplete="new-password"
          placeholder={t('auth.confirmPasswordPlaceholder')}
        />
      </View>
    </AuthFormLayout>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    back: { marginBottom: spacing.xl },
    backCircle: {
      width: 48,
      height: 48,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.sm,
    },
    title: { ...typography.display, color: colors.text, fontSize: 32 },
    subtitle: {
      ...typography.body,
      color: colors.textSecondary,
      marginTop: spacing.xs,
      marginBottom: spacing.sm,
      lineHeight: 24,
    },
    hint: {
      ...typography.bodySmall,
      color: colors.textMuted,
      marginBottom: spacing.xl,
      lineHeight: 20,
    },
    form: { gap: spacing.xs },
    error: {
      color: colors.error,
      textAlign: 'center',
      ...typography.bodySmall,
      marginBottom: spacing.sm,
    },
  });
}
