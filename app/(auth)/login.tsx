import React, { useState, useEffect, useRef } from 'react';
import { getSupabase } from '../../src/lib/supabase';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../../src/components/ui/Button';
import { TextField } from '../../src/components/ui/TextField';
import { AuthFormLayout } from '../../src/components/auth/AuthFormLayout';
import { useAuth } from '../../src/context/AuthContext';
import { getAuthErrorMessage } from '../../src/lib/authErrors';
import { api } from '../../src/services/api/client';
import { spacing, radius, typography} from '../../src/theme';
import { AppColors, colorsDark } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { shadowsDark } from '../../src/theme/shadows';
import { useTranslation } from '../../src/context/LocaleContext';
import type { User } from '../../src/types';
import { isValidEmail } from '../../src/lib/emailValidation';

const MIN_PASSWORD_LENGTH = 6;
const authColors = colorsDark;
const authShadows = shadowsDark;
const styles = createStyles(authColors, authShadows);

type LoginStep = 'email' | 'password' | 'setup' | 'no_account';

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { login } = useAuth();
  const { email: emailParam, from_payment } = useLocalSearchParams<{
    email?: string;
    from_payment?: string;
  }>();
  const [step, setStep] = useState<LoginStep>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const warmedUpRef = useRef(false);

  useEffect(() => {
    if (typeof emailParam === 'string' && emailParam.trim()) {
      setEmail(emailParam.trim());
    }
  }, [emailParam]);

  useEffect(() => {
    if (warmedUpRef.current) return;
    warmedUpRef.current = true;
    void getSupabase()?.auth.getSession();
  }, []);

  const finishAuth = async (loggedInUser?: User) => {
    const storedUser = loggedInUser ?? (await api.auth.getStoredUser());

    if (!storedUser?.onboardingCompleted) {
      router.replace('/(auth)/onboarding');
      return;
    }

    router.replace('/');
  };

  const resetPasswordFields = () => {
    setPassword('');
    setConfirmPassword('');
  };

  const handleBack = () => {
    setError('');
    if (step === 'email') {
      router.back();
      return;
    }
    resetPasswordFields();
    setStep('email');
  };

  const handleContinueEmail = async () => {
    const trimmed = email.trim();
    if (!trimmed) {
      setError(t('auth.emailRequired'));
      return;
    }
    if (!isValidEmail(trimmed)) {
      setError(t('auth.invalidEmail'));
      return;
    }

    setLoading(true);
    setError('');
    try {
      const { status } = await api.auth.checkAuthEmail(trimmed);
      resetPasswordFields();

      if (status === 'not_found') {
        if (from_payment === '1') {
          setStep('setup');
          return;
        }
        setStep('no_account');
        return;
      }

      if (status === 'password_setup') {
        setStep('setup');
        return;
      }

      setStep('password');
    } catch (e) {
      setError(getAuthErrorMessage(e, t));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async () => {
    if (!password) {
      setError(t('auth.fillAllFields'));
      return;
    }

    setLoading(true);
    setError('');
    try {
      const loggedIn = await login(email.trim(), password);
      await finishAuth(loggedIn);
    } catch (e) {
      setError(getAuthErrorMessage(e, t));
    } finally {
      setLoading(false);
    }
  };

  const handleSetupPassword = async () => {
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
      await api.auth.setupInitialPassword(email.trim(), password);
      const loggedIn = await login(email.trim(), password);
      await finishAuth(loggedIn);
    } catch (e) {
      const message = (e as Error)?.message ?? '';
      if (message === 'Password already set') {
        resetPasswordFields();
        setStep('password');
        setError(t('auth.passwordAlreadySet'));
        return;
      }
      setError(getAuthErrorMessage(e, t));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setError(t('auth.emailRequired'));
      return;
    }
    if (!isValidEmail(trimmed)) {
      setError(t('auth.invalidEmail'));
      return;
    }

    setLoading(true);
    setError('');
    try {
      await api.auth.requestPasswordReset(trimmed);
      router.push({
        pathname: '/reset-password',
        params: { email: trimmed },
      });
    } catch (e) {
      setError(getAuthErrorMessage(e, t));
    } finally {
      setLoading(false);
    }
  };

  const title =
    step === 'email'
      ? t('auth.loginTitle')
      : step === 'password'
        ? t('auth.loginPasswordTitle')
        : step === 'setup'
          ? t('auth.loginSetupTitle')
          : t('auth.noAccountTitle');

  const paymentFromWeb = from_payment === '1';

  const subtitle =
    step === 'email'
      ? paymentFromWeb
        ? t('auth.memberAccessBody')
        : t('auth.loginEmailSubtitle')
      : step === 'password'
        ? t('auth.loginPasswordSubtitle', { email: email.trim() })
        : step === 'setup'
          ? t('auth.loginSetupSubtitle', { email: email.trim() })
          : t('auth.accountNotFound');

  const primaryAction =
    step === 'email'
      ? handleContinueEmail
      : step === 'password'
        ? handlePasswordLogin
        : step === 'setup'
          ? handleSetupPassword
          : handleBack;

  const primaryLabel =
    step === 'email'
      ? t('auth.continue')
      : step === 'password'
        ? t('auth.login')
        : step === 'setup'
          ? t('auth.createPasswordAndLogin')
          : t('auth.backToLogin');

  return (
    <AuthFormLayout
      footer={
        <>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title={primaryLabel} onPress={primaryAction} loading={loading} fullWidth />
        </>
      }
    >
      <TouchableOpacity onPress={handleBack} style={styles.back} accessibilityLabel={t('common.back')}>
        <View style={styles.backCircle}>
          <Ionicons name="arrow-back" size={22} color={authColors.text} />
        </View>
      </TouchableOpacity>

      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
      {step === 'no_account' ? (
        <Text style={styles.noAccountHint}>{t('auth.noAccountCreateHint')}</Text>
      ) : null}

      <View style={styles.form}>
        {step === 'email' ? (
          <>
            <TextField
              label={t('auth.email')}
              icon="mail-outline"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              placeholder={t('auth.emailPlaceholder')}
            />
            <TouchableOpacity
              onPress={handleForgotPassword}
              style={styles.forgotLink}
              disabled={loading || !email.trim()}
            >
              <Text style={styles.forgotLinkText}>{t('auth.forgotPassword')}</Text>
            </TouchableOpacity>
          </>
        ) : null}

        {step === 'password' ? (
          <>
            <TextField
              label={t('auth.password')}
              icon="lock-closed-outline"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              placeholder="••••••••"
            />
            <TouchableOpacity
              onPress={handleForgotPassword}
              style={styles.forgotLink}
              disabled={loading}
            >
              <Text style={styles.forgotLinkText}>{t('auth.forgotPassword')}</Text>
            </TouchableOpacity>
          </>
        ) : null}

        {step === 'setup' ? (
          <>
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
          </>
        ) : null}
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
      marginBottom: spacing.xl,
      lineHeight: 24,
    },
    noAccountHint: {
      ...typography.body,
      color: colors.textMuted,
      marginTop: -spacing.md,
      marginBottom: spacing.xl,
      lineHeight: 22,
    },
    form: { gap: spacing.xs },
    error: { color: colors.error, textAlign: 'center', ...typography.bodySmall, marginBottom: spacing.sm },
    forgotLink: { alignSelf: 'flex-end', marginTop: spacing.xs },
    forgotLinkText: { ...typography.label, color: colors.accent },
  });
}
