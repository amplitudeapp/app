import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../ui/Button';
import { PREMIUM_PLAN } from '../../constants/subscription';
import { spacing, radius, typography} from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LocaleContext';
import { getPremiumPromptCopy, getSubscriptionFeatures } from '../../i18n';

type PromptReason = 'onboarding' | 'program' | 'session' | 'home' | 'community';

interface PremiumModalProps {
  visible: boolean;
  reason: PromptReason;
  onClose: () => void;
  onSubscribe: () => void;
}

export function PremiumModal({ visible, reason, onClose, onSubscribe }: PremiumModalProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t, locale } = useTranslation();
  const copy = getPremiumPromptCopy(locale, reason);
  const features = getSubscriptionFeatures(locale);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <TouchableOpacity style={styles.close} onPress={onClose} accessibilityLabel={t('common.close')}>
            <Ionicons name="close" size={22} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={styles.iconWrap}>
            <Ionicons name="diamond" size={28} color={colors.textInverse} />
          </View>

          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.subtitle}>{copy.subtitle}</Text>

          <View style={styles.priceBox}>
            <Text style={styles.price}>{PREMIUM_PLAN.priceMonthly}€</Text>
            <Text style={styles.priceLabel}>{t('subscription.perMonthNoCommit')}</Text>
          </View>

          <View style={styles.features}>
            {features.slice(0, 3).map((f) => (
              <View key={f} style={styles.featureRow}>
                <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
                <Text style={styles.featureText}>{f}</Text>
              </View>
            ))}
          </View>

          <Button title={t('subscription.upgrade')} onPress={onSubscribe} fullWidth />
          <TouchableOpacity onPress={onClose} style={styles.later}>
            <Text style={styles.laterText}>{t('subscription.later')}</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
      padding: spacing.lg,
    },
    card: {
      backgroundColor: colors.surfaceElevated,
      borderRadius: radius.xl,
      padding: spacing.lg,
      ...shadows.lg,
    },
    close: {
      position: 'absolute',
      top: spacing.md,
      right: spacing.md,
      zIndex: 1,
    },
    iconWrap: {
      width: 56,
      height: 56,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
      marginBottom: spacing.md,
      ...shadows.accent,
    },
    title: {
      ...typography.h2,
      color: colors.text,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    subtitle: {
      ...typography.body,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 24,
      marginBottom: spacing.lg,
    },
    priceBox: {
      alignItems: 'center',
      marginBottom: spacing.lg,
    },
    price: {
      ...typography.display,
      color: colors.accent,
      fontSize: 40,
    },
    priceLabel: {
      ...typography.bodySmall,
      color: colors.textMuted,
      marginTop: spacing.xs,
    },
    features: {
      gap: spacing.sm,
      marginBottom: spacing.lg,
    },
    featureRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    featureText: {
      ...typography.bodySmall,
      color: colors.textSecondary,
      flex: 1,
    },
    later: {
      alignItems: 'center',
      paddingVertical: spacing.md,
    },
    laterText: {
      ...typography.label,
      color: colors.textMuted,
    },
  });
}
