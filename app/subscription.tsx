import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../src/components/ui/Button';
import { PREMIUM_PLAN } from '../src/constants/subscription';
import { subscriptionService } from '../src/services/subscription';
import { useAuth } from '../src/context/AuthContext';
import { spacing, radius, typography} from '../src/theme';
import { AppColors } from '../src/theme/colors';
import type { AppShadows } from '../src/theme/shadows';
import { useThemedStyles } from '../src/hooks/useThemedStyles';
import { useTheme } from '../src/context/ThemeContext';
import { useTranslation } from '../src/context/LocaleContext';
import { getSubscriptionFeatures } from '../src/i18n';

export default function SubscriptionScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t, locale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, refreshUser, isPremium } = useAuth();
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const features = getSubscriptionFeatures(locale);

  const handlePurchase = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const result = await subscriptionService.purchase(user.id);
      if (result.success) {
        await refreshUser();
        Alert.alert(t('subscription.welcome'), t('subscription.welcomeBody'));
        router.back();
      } else if (result.error !== 'cancelled') {
        Alert.alert(t('common.error'), result.error ?? t('subscription.paymentFailed'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async () => {
    if (!user) return;
    setRestoring(true);
    try {
      const result = await subscriptionService.restorePurchases(user.id);
      if (result.success) {
        await refreshUser();
        Alert.alert(t('subscription.restored'), t('subscription.restoredBody'));
        router.back();
      } else {
        Alert.alert(t('subscription.noneFound'), result.error ?? t('subscription.noneFoundBody'));
      }
    } finally {
      setRestoring(false);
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
    >
      <TouchableOpacity onPress={() => router.back()} style={styles.close}>
        <Ionicons name="close" size={28} color={colors.text} />
      </TouchableOpacity>

      <View style={styles.heroIcon}>
        <Ionicons name="diamond" size={32} color={colors.textInverse} />
      </View>

      <Text style={styles.title}>{t('subscription.title')}</Text>
      <Text style={styles.subtitle}>{t('subscription.subtitle')}</Text>

      {isPremium && (
        <View style={styles.activeBadge}>
          <Ionicons name="checkmark-circle" size={20} color={colors.success} />
          <Text style={styles.activeText}>{t('subscription.active')}</Text>
        </View>
      )}

      <View style={styles.priceCard}>
        <Text style={styles.price}>{PREMIUM_PLAN.priceMonthly}€</Text>
        <Text style={styles.pricePeriod}>{t('subscription.perMonth')}</Text>
        <Text style={styles.noCommitment}>{t('subscription.noCommitment')}</Text>
      </View>

      {features.map((feature) => (
        <View key={feature} style={styles.feature}>
          <View style={styles.checkCircle}>
            <Ionicons name="checkmark" size={14} color={colors.textInverse} />
          </View>
          <Text style={styles.featureText}>{feature}</Text>
        </View>
      ))}

      <Text style={styles.legal}>{t('subscription.legal')}</Text>

      {!isPremium && (
        <Button
          title={t('subscription.subscribe', { price: PREMIUM_PLAN.priceMonthly })}
          onPress={handlePurchase}
          loading={loading}
          fullWidth
          style={styles.cta}
        />
      )}
      <Button
        title={t('subscription.restore')}
        variant="ghost"
        onPress={handleRestore}
        loading={restoring}
        fullWidth
      />
    </ScrollView>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  close: { alignSelf: 'flex-end', marginBottom: spacing.md },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.lg,
    ...shadows.accent,
  },
  title: { ...typography.display, color: colors.text, fontSize: 32, textAlign: 'center' },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    textAlign: 'center',
    lineHeight: 24,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.successMuted,
    padding: spacing.md,
    borderRadius: radius.lg,
    marginBottom: spacing.lg,
  },
  activeText: { color: colors.success, fontFamily: 'Satoshi-Bold' },
  priceCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    marginBottom: spacing.lg,
    ...shadows.md,
  },
  price: { ...typography.display, color: colors.accent, fontSize: 52 },
  pricePeriod: { ...typography.h3, color: colors.textMuted },
  noCommitment: {
    ...typography.label,
    color: colors.accent,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  feature: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  checkCircle: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: { ...typography.body, color: colors.text, flex: 1 },
  legal: {
    ...typography.bodySmall,
    color: colors.textMuted,
    lineHeight: 20,
    marginVertical: spacing.lg,
  },
  cta: { marginBottom: spacing.sm },
  });
}
