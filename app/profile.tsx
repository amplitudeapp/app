import React from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../src/components/ui/Button';
import { RemoteImage } from '../src/components/ui/RemoteImage';
import { useAuth } from '../src/context/AuthContext';
import { spacing, radius, typography} from '../src/theme';
import { AppColors } from '../src/theme/colors';
import type { AppShadows } from '../src/theme/shadows';
import { useThemedStyles } from '../src/hooks/useThemedStyles';
import { useTheme } from '../src/context/ThemeContext';
import { useTranslation } from '../src/context/LocaleContext';
import { getSubscriptionOfferLabel } from '../src/lib/subscriptionDisplay';

export default function ProfileScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const subscriptionLabel = user
    ? getSubscriptionOfferLabel(user, t('common.premium'))
    : t('common.premium');

  const handleLogout = async () => {
    await logout();
  };

  const menuItems = [
    { icon: 'settings-outline' as const, label: t('profile.settings'), route: '/settings' as const },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.md,
        paddingBottom: insets.bottom + spacing.xxl,
        paddingHorizontal: spacing.lg,
      }}
    >
      <TouchableOpacity onPress={() => router.back()} style={styles.back}>
        <View style={styles.backCircle}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </View>
      </TouchableOpacity>

      <View style={styles.profileHeader}>
        <View style={styles.avatar}>
          {user?.avatarUrl ? (
            <RemoteImage uri={user.avatarUrl} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarText}>{user?.firstName?.charAt(0) ?? 'A'}</Text>
          )}
        </View>
        <Text style={styles.name}>{user?.firstName} {user?.lastName}</Text>
        <Text style={styles.email}>{user?.email}</Text>
        <View style={styles.premiumBadge}>
          <Ionicons name="star" size={14} color={colors.textInverse} />
          <Text style={styles.premiumText}>{subscriptionLabel}</Text>
        </View>
      </View>

      {menuItems.map((item) => (
        <TouchableOpacity
          key={item.route}
          style={styles.menuItem}
          onPress={() => router.push(item.route)}
        >
          <View style={styles.menuIcon}>
            <Ionicons name={item.icon} size={20} color={colors.settingsIconColor} />
          </View>
          <Text style={styles.menuLabel}>{item.label}</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </TouchableOpacity>
      ))}

      <Button title={t('profile.logout')} variant="outline" onPress={handleLogout} fullWidth />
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
  profileHeader: { alignItems: 'center', marginBottom: spacing.xl },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    overflow: 'hidden',
    ...shadows.accent,
  },
  avatarImage: {
    width: 88,
    height: 88,
    borderRadius: radius.full,
  },
  avatarText: { ...typography.h1, color: colors.textInverse, fontFamily: 'Satoshi-Bold' },
  name: { ...typography.h2, color: colors.text },
  email: { ...typography.bodySmall, color: colors.textMuted, marginTop: spacing.xs },
  premiumBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    marginTop: spacing.md,
  },
  premiumText: { ...typography.caption, color: colors.textInverse, fontFamily: 'Satoshi-Bold' },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.settingsIconBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  menuLabel: { ...typography.label, color: colors.text, flex: 1 },
  });
}
