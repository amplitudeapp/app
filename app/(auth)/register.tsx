import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../../src/components/ui/Button';
import { TextField } from '../../src/components/ui/TextField';
import { AuthFormLayout } from '../../src/components/auth/AuthFormLayout';
import { useAuth } from '../../src/context/AuthContext';
import { getAuthErrorMessage } from '../../src/lib/authErrors';
import { isAccountAlreadyExistsError } from '../../src/lib/authAccountExists';
import { getEmailTypoHint, isValidEmail } from '../../src/lib/emailValidation';
import { Image } from 'react-native';
import { getSupabase } from '../../src/lib/supabase';
import { warmRegisterAppUser } from '../../src/services/auth/registerAppUser';
import { fetchOnboardingImages } from '../../src/services/supabase/onboarding';
import { spacing, radius, typography} from '../../src/theme';
import { AppColors, colorsDark } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { shadowsDark } from '../../src/theme/shadows';
import { useTranslation } from '../../src/context/LocaleContext';

const MIN_PASSWORD_LENGTH = 6;
const authColors = colorsDark;
const authShadows = shadowsDark;
const styles = createStyles(authColors, authShadows);

export default function RegisterScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { register } = useAuth();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingHint, setLoadingHint] = useState('');
  const [error, setError] = useState('');
  const warmedUpRef = useRef(false);

  useEffect(() => {
    if (warmedUpRef.current) return;
    warmedUpRef.current = true;
    const sb = getSupabase();
    if (!sb) return;
    void sb.auth.getSession();
    void warmRegisterAppUser(sb);
    // Image prefetch is done post-registration (authenticated) inside submitRegister
  }, []);

  const redirectExistingAccount = (hint: string) => {
    Alert.alert(t('auth.alreadyRegistered'), hint, [
      {
        text: t('auth.login'),
        onPress: () =>
          router.replace({
            pathname: '/(auth)/login',
            params: { email: email.trim() },
          }),
      },
    ]);
  };

  const handleRegister = async () => {
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !password) {
      setError(t('auth.fillAllFields'));
      return;
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t('auth.passwordMin', { count: MIN_PASSWORD_LENGTH }));
      return;
    }

    if (!isValidEmail(email.trim())) {
      setError(t('auth.invalidEmail'));
      return;
    }

    const emailTypo = getEmailTypoHint(email);
    if (emailTypo) {
      Alert.alert(t('auth.emailTypoTitle'), t('auth.emailTypoBody', { suggestion: emailTypo }), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('auth.continue'),
          onPress: () => void submitRegister(),
        },
      ]);
      return;
    }

    await submitRegister();
  };

  const submitRegister = async () => {
    setLoading(true);
    setLoadingHint(t('auth.registerCreating'));
    setError('');
    try {
      await register({
        email: email.trim(),
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      });
      // Now authenticated — fetch + prefetch onboarding images while navigating
      void fetchOnboardingImages().then((urls) => Promise.all(urls.map((url) => Image.prefetch(url))));
      router.replace('/(auth)/onboarding');
    } catch (e) {
      if (isAccountAlreadyExistsError(e)) {
        redirectExistingAccount(t('auth.alreadyRegisteredLoginHint'));
        return;
      }

      setError(getAuthErrorMessage(e, t));
    } finally {
      setLoading(false);
      setLoadingHint('');
    }
  };

  return (
    <AuthFormLayout
      footer={
        <>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {loadingHint ? <Text style={styles.loadingHint}>{loadingHint}</Text> : null}
          <Button title={t('auth.createAccount')} onPress={handleRegister} loading={loading} fullWidth />
        </>
      }
    >
      <TouchableOpacity onPress={() => router.back()} style={styles.back}>
        <View style={styles.backCircle}>
          <Ionicons name="arrow-back" size={22} color={authColors.text} />
        </View>
      </TouchableOpacity>

      <Text style={styles.title}>{t('auth.registerTitle')}</Text>
      <Text style={styles.subtitle}>{t('auth.registerPricing')}</Text>

      <View style={styles.form}>
        <View style={styles.row}>
          <TextField
            label={t('auth.firstName')}
            value={firstName}
            onChangeText={setFirstName}
            autoComplete="given-name"
            placeholder={t('auth.firstName')}
            containerStyle={styles.half}
          />
          <TextField
            label={t('auth.lastName')}
            value={lastName}
            onChangeText={setLastName}
            autoComplete="family-name"
            placeholder={t('auth.lastName')}
            containerStyle={styles.half}
          />
        </View>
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
        <TextField
          label={t('auth.password')}
          icon="lock-closed-outline"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          placeholder={t('auth.passwordMinLabel', { count: MIN_PASSWORD_LENGTH })}
          hint={t('auth.passwordMinLabel', { count: MIN_PASSWORD_LENGTH })}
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
      marginBottom: spacing.xl,
    },
    form: { gap: spacing.xs },
    row: { flexDirection: 'row', gap: spacing.sm },
    half: { flex: 1, marginBottom: 0 },
    error: { color: colors.error, textAlign: 'center', ...typography.bodySmall },
    loadingHint: {
      color: colors.textSecondary,
      textAlign: 'center',
      ...typography.bodySmall,
      marginBottom: spacing.sm,
    },
  });
}
