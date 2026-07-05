import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../src/components/ui/Button';
import { TextField } from '../src/components/ui/TextField';
import { AuthFormLayout } from '../src/components/auth/AuthFormLayout';
import { getAuthErrorMessage } from '../src/lib/authErrors';
import { api } from '../src/services/api/client';
import {
  handleSupabaseAuthDeepLink,
  isAuthRecoveryUrl,
  subscribeToAuthDeepLinks,
} from '../src/lib/authDeepLink';
import { getSupabase } from '../src/lib/supabase';
import { spacing, radius, typography } from '../src/theme';
import { AppColors, colorsDark } from '../src/theme/colors';
import type { AppShadows } from '../src/theme/shadows';
import { shadowsDark } from '../src/theme/shadows';
import { useTranslation } from '../src/context/LocaleContext';
import { BRAND_ACCENT } from '../src/theme/brand';

const MIN_PASSWORD_LENGTH = 6;
const RECOVERY_WAIT_MS = 10_000;
const authColors = colorsDark;
const authShadows = shadowsDark;
const styles = createStyles(authColors, authShadows);

type ScreenState = 'loading' | 'otp' | 'form' | 'invalid';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { email: emailParam, mode } = useLocalSearchParams<{
    email?: string;
    mode?: string;
  }>();
  const emailFromRoute = typeof emailParam === 'string' ? emailParam.trim() : '';
  const otpMode = mode === 'otp' && Boolean(emailFromRoute);

  const [screenState, setScreenState] = useState<ScreenState>(otpMode ? 'otp' : 'loading');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const recoveryReady = useRef(false);
  const processingUrl = useRef(false);

  const markRecoveryReady = useCallback(() => {
    if (recoveryReady.current) return;
    recoveryReady.current = true;
    setScreenState('form');
  }, []);

  const processAuthUrl = useCallback(
    async (url?: string | null) => {
      if (!url || !isAuthRecoveryUrl(url)) return;
      if (recoveryReady.current) return;

      processingUrl.current = true;
      try {
        const result = await handleSupabaseAuthDeepLink(url);
        if (result === 'recovery' || result === 'session') {
          markRecoveryReady();
        }
      } catch (e) {
        if (recoveryReady.current) return;
        const hasSession = Boolean(await getSupabase()?.auth.getSession().then((r) => r.data.session));
        if (hasSession) {
          markRecoveryReady();
          return;
        }
        if (otpMode) {
          setError(getAuthErrorMessage(e, t));
          return;
        }
        setError(getAuthErrorMessage(e, t));
        setScreenState('invalid');
        recoveryReady.current = true;
      } finally {
        processingUrl.current = false;
      }
    },
    [markRecoveryReady, otpMode, t]
  );

  useEffect(() => {
    if (otpMode) return;

    const sb = getSupabase();
    if (!sb) {
      setScreenState('invalid');
      return;
    }

    const { data: { subscription } } = sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) {
        markRecoveryReady();
      }
    });

    void Linking.getInitialURL().then(processAuthUrl);
    const unsubscribeLinking = subscribeToAuthDeepLinks((url) => {
      void processAuthUrl(url);
    });

    const settleTimer = setTimeout(() => {
      if (recoveryReady.current || processingUrl.current) return;

      void sb.auth.getSession().then(({ data: { session } }) => {
        if (recoveryReady.current || processingUrl.current) return;
        if (session) {
          markRecoveryReady();
          return;
        }
        if (emailFromRoute) {
          setScreenState('otp');
          return;
        }
        setScreenState('invalid');
        recoveryReady.current = true;
      });
    }, RECOVERY_WAIT_MS);

    return () => {
      subscription.unsubscribe();
      unsubscribeLinking();
      clearTimeout(settleTimer);
    };
  }, [emailFromRoute, markRecoveryReady, otpMode, processAuthUrl]);

  const handleSavePassword = async () => {
    if (!password || !confirmPassword) {
      setError(t('auth.fillAllFields'));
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
      if (screenState === 'otp') {
        if (!emailFromRoute) {
          setError(t('auth.emailRequired'));
          return;
        }
        const code = otpCode.trim();
        if (code.length < 6) {
          setError(t('auth.resetOtpRequired'));
          return;
        }
        await api.auth.completePasswordResetWithOtp(emailFromRoute, code, password);
        router.replace('/(auth)/login');
        return;
      }

      await api.auth.updatePassword(password);
      await api.auth.logout();
      router.replace('/(auth)/login');
    } catch (e) {
      setError(getAuthErrorMessage(e, t));
    } finally {
      setLoading(false);
    }
  };

  if (screenState === 'loading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={BRAND_ACCENT} />
      </View>
    );
  }

  if (screenState === 'invalid') {
    return (
      <AuthFormLayout
        footer={
          <>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {emailFromRoute ? (
              <Button
                title={t('auth.resetEnterCode')}
                onPress={() => {
                  setError('');
                  recoveryReady.current = false;
                  setScreenState('otp');
                }}
                fullWidth
              />
            ) : null}
            <Button
              title={t('auth.backToLogin')}
              onPress={() => router.replace('/(auth)/login')}
              fullWidth
            />
          </>
        }
      >
        <Text style={styles.title} accessibilityRole="header">
          {t('auth.resetPasswordTitle')}
        </Text>
        <Text style={styles.subtitle}>{t('auth.resetLinkInvalid')}</Text>
      </AuthFormLayout>
    );
  }

  const subtitle =
    screenState === 'otp'
      ? t('auth.resetOtpSubtitle', { email: emailFromRoute })
      : t('auth.resetPasswordSubtitle');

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

      <View style={styles.form}>
        {screenState === 'otp' ? (
          <TextField
            label={t('auth.resetOtpLabel')}
            icon="key-outline"
            value={otpCode}
            onChangeText={setOtpCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            placeholder="123456"
            maxLength={6}
          />
        ) : null}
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
    centered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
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
      marginBottom: spacing.xl,
      lineHeight: 24,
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
