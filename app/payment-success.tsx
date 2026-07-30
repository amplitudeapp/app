import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTranslation } from '../src/context/LocaleContext';
import { BRAND_ACCENT } from '../src/theme/brand';
import { spacing, typography } from '../src/theme';

export default function PaymentSuccessScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { email } = useLocalSearchParams<{ email?: string }>();

  useEffect(() => {
    const trimmedEmail = typeof email === 'string' ? email.trim() : '';

    const timer = setTimeout(() => {
      router.replace({
        pathname: '/(auth)/login',
        params: {
          from_payment: '1',
          ...(trimmedEmail ? { email: trimmedEmail } : {}),
        },
      });
    }, 300);

    return () => clearTimeout(timer);
  }, [email, router]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={BRAND_ACCENT} />
      <Text style={styles.title}>{t('auth.paymentSuccessTitle')}</Text>
      <Text style={styles.subtitle}>{t('auth.paymentSuccessSubtitle')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0B0B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  title: {
    ...typography.h2,
    color: '#FFFFFF',
    textAlign: 'center',
    marginTop: spacing.md,
  },
  subtitle: {
    ...typography.body,
    color: 'rgba(255,255,255,0.72)',
    textAlign: 'center',
    lineHeight: 24,
  },
});
