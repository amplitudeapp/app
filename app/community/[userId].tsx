import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Card } from '../../src/components/ui/Card';
import { api } from '../../src/services/api/client';
import { getLatestMeasurementsByType } from '../../src/lib/progressStats';
import { CommunityMemberProfile, ProgressMeasurement } from '../../src/types';
import { spacing, radius, typography} from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';

import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';

export default function CommunityMemberScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<CommunityMemberProfile | null>(null);
  const [measurements, setMeasurements] = useState<ProgressMeasurement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    Promise.all([
      api.community.getMemberProfile(userId),
      api.community.getMemberStats(userId),
    ])
      .then(([member, stats]) => {
        setProfile(member);
        setMeasurements(stats);
      })
      .catch(() => {
        setProfile(null);
        setMeasurements([]);
      })
      .finally(() => setLoading(false));
  }, [userId]);

  const displayName = profile?.firstName?.trim() || 'Utilisateur';
  const latestStats = getLatestMeasurementsByType(measurements);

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

      {loading ? (
        <ActivityIndicator color={colors.accentText} style={styles.loader} />
      ) : !profile ? (
        <Text style={styles.empty}>Profil introuvable.</Text>
      ) : (
        <>
          <View style={styles.header}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {profile.firstName?.charAt(0) ?? 'A'}
              </Text>
            </View>
            <Text style={styles.name}>{displayName}</Text>
            {profile.shareStatsCommunity ? (
              <View style={styles.badge}>
                <Ionicons name="stats-chart" size={14} color={colors.accentText} />
                <Text style={styles.badgeText}>Stats partagées</Text>
              </View>
            ) : (
              <Text style={styles.privateHint}>Stats non partagées</Text>
            )}
          </View>

          {!profile.shareStatsCommunity ? (
            <Card elevated style={styles.card}>
              <Ionicons name="lock-closed-outline" size={28} color={colors.textMuted} />
              <Text style={styles.cardTitle}>Stats privées</Text>
              <Text style={styles.cardSub}>
                Cet utilisateur n'a pas activé le partage de ses statistiques dans les paramètres.
              </Text>
            </Card>
          ) : latestStats.length === 0 ? (
            <Card elevated style={styles.card}>
              <Ionicons name="analytics-outline" size={28} color={colors.textMuted} />
              <Text style={styles.cardTitle}>Aucune mesure</Text>
              <Text style={styles.cardSub}>
                Aucune statistique enregistrée pour le moment.
              </Text>
            </Card>
          ) : (
            <View>
              <Text style={styles.sectionTitle}>Dernières mesures</Text>
              {latestStats.map((m) => (
                <Card key={m.id} elevated style={styles.statRow}>
                  <View>
                    <Text style={styles.statLabel}>{m.label}</Text>
                    <Text style={styles.statDate}>
                      {format(new Date(m.recordedAt), 'd MMMM yyyy', { locale: fr })}
                    </Text>
                  </View>
                  <Text style={styles.statValue}>
                    {m.value} {m.unit}
                  </Text>
                </Card>
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  back: { marginBottom: spacing.lg },
  backCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  loader: { marginTop: spacing.xxl },
  empty: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  header: { alignItems: 'center', marginBottom: spacing.xl },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  avatarText: {
    ...typography.h2,
    color: colors.textInverse,
    fontFamily: 'Satoshi-Bold',
  },
  name: { ...typography.h2, color: colors.text },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
    backgroundColor: colors.accentSubtle,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  badgeText: { ...typography.caption, color: colors.accentText },
  privateHint: {
    ...typography.bodySmall,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
  sectionTitle: {
    ...typography.label,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  card: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  cardTitle: { ...typography.h3, color: colors.text },
  cardSub: {
    ...typography.bodySmall,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    paddingVertical: spacing.md,
  },
  statLabel: { ...typography.label, color: colors.text },
  statDate: { ...typography.bodySmall, color: colors.textMuted, marginTop: 4 },
  statValue: {
    ...typography.h3,
    color: colors.accentText,
    fontFamily: 'Satoshi-Bold',
  },
  });
}
