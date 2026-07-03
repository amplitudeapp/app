import React, { useState } from 'react';
import { View, Text, StyleSheet, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../context/LocaleContext';
import { PREMIUM_SUBSCRIBE_URL } from '../../constants/subscription';
import { spacing, radius, typography } from '../../theme';
import { BRAND_ACCENT, BRAND_ON_ACCENT } from '../../theme/brand';

const BG = '#0B0B0B';

export function SubscriptionExpiredScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { logout, refreshUser } = useAuth();
  const [checking, setChecking] = useState(false);

  const handleRetry = async () => {
    setChecking(true);
    try {
      await refreshUser();
    } finally {
      setChecking(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xl }]}>
      <View style={styles.iconWrap}>
        <Ionicons name="lock-closed" size={28} color={BRAND_ON_ACCENT} />
      </View>

      <Text style={styles.title}>{t('access.expiredTitle')}</Text>
      <Text style={styles.subtitle}>{t('access.expiredBody')}</Text>

      <Button
        title={t('access.retryCta')}
        variant="secondary"
        loading={checking}
        onPress={() => void handleRetry()}
        fullWidth
        style={styles.retry}
      />
      <Button
        title={t('access.renewCta')}
        onPress={() => void Linking.openURL(PREMIUM_SUBSCRIBE_URL)}
        fullWidth
        style={styles.cta}
      />
      <Button title={t('profile.logout')} variant="ghost" onPress={() => void logout()} fullWidth />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: BRAND_ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.h1,
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  subtitle: {
    ...typography.body,
    color: 'rgba(255,255,255,0.72)',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: spacing.xl,
  },
  retry: { alignSelf: 'stretch', marginBottom: spacing.sm },
  cta: { alignSelf: 'stretch', marginBottom: spacing.sm },
});
