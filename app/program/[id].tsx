import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ImageBackground,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { SessionCard } from '../../src/components/session/SessionCard';
import { Button } from '../../src/components/ui/Button';
import { Badge } from '../../src/components/ui/Card';
import { formatDuration } from '../../src/lib/format';
import { useAuth } from '../../src/context/AuthContext';
import { useSubscription } from '../../src/context/SubscriptionContext';
import { useProgram } from '../../src/hooks/useContent';
import {
  getProgramComplementaryVideos,
  getProgramSignatureVideos,
} from '../../src/lib/programSessions';
import { canAccessProgram, isVideoLocked } from '../../src/lib/contentAccess';
import { spacing, radius, typography} from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';

import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';

export default function ProgramDetailScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { updateUser, user, isPremium } = useAuth();
  const { requirePremium } = useSubscription();
  const { program, videos, loading } = useProgram(id ?? '');

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!program) {
    return (
      <View style={styles.error}>
        <Text style={styles.errorText}>Programme introuvable.</Text>
      </View>
    );
  }

  const signatureVideos = getProgramSignatureVideos(program, videos);
  const complementaries = getProgramComplementaryVideos(program, videos);
  const isActive = user?.currentProgramId === program.id;
  const needsPremium = !canAccessProgram(program, isPremium);

  const handleStart = async () => {
    if (needsPremium && !requirePremium('program')) return;
    await updateUser({ currentProgramId: program.id });
    router.back();
  };

  const openSession = (videoId: string) => {
    const video = videos.find((v) => v.id === videoId);
    if (!video) return;
    if (isVideoLocked(video, isPremium) && !requirePremium('program')) return;
    router.push(`/session/${videoId}`);
  };

  return (
    <ScrollView style={styles.container} bounces={false}>
      <ImageBackground source={{ uri: program.coverImageUrl }} style={styles.hero}>
        <LinearGradient colors={['transparent', colors.gradientFade]} style={StyleSheet.absoluteFill} />
        <TouchableOpacity style={[styles.back, { top: insets.top + spacing.sm }]} onPress={() => router.back()}>
          <View style={styles.backCircle}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </View>
        </TouchableOpacity>
      </ImageBackground>

      <View style={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.badgeRow}>
          <Badge label={`${program.durationWeeks} semaines`} variant="accent" />
          {program.isPremium && !isPremium && (
            <Badge label="Premium" variant="coral" />
          )}
        </View>
        <Text style={styles.title}>{program.title}</Text>
        <Text style={styles.tagline}>{program.tagline}</Text>
        <Text style={styles.description}>{program.description}</Text>

        <View style={styles.structure}>
          <View style={styles.structureItem}>
            <View style={styles.structureIcon}>
              <Ionicons name="videocam" size={18} color={colors.textInverse} />
            </View>
            <View>
              <Text style={styles.structureLabel}>
                {signatureVideos.length > 1
                  ? `${signatureVideos.length} Cours guidés`
                  : '1 Cours signature'}
              </Text>
              <Text style={styles.structureMeta}>
                {signatureVideos[0]
                  ? formatDuration(signatureVideos[0].durationSeconds)
                  : '25 min'}{' '}
                · Guidé
              </Text>
            </View>
          </View>
          <View style={styles.structureItem}>
            <View style={styles.structureIcon}>
              <Ionicons name="timer-outline" size={18} color={colors.textInverse} />
            </View>
            <View>
              <Text style={styles.structureLabel}>
                {complementaries.length > 0
                  ? `${complementaries.length} Training${complementaries.length > 1 ? 's' : ''} silencieux`
                  : 'Trainings silencieux'}
              </Text>
              <Text style={styles.structureMeta}>10–20 min · Timer & séries</Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Semaine 1</Text>
        {signatureVideos.map((video) => (
          <SessionCard
            key={video.id}
            video={video}
            locked={isVideoLocked(video, isPremium)}
            onPress={() => openSession(video.id)}
          />
        ))}
        {complementaries.map((video, i) => (
          <SessionCard
            key={video.id}
            video={video}
            index={String.fromCharCode(65 + i)}
            locked={isVideoLocked(video, isPremium)}
            onPress={() => openSession(video.id)}
          />
        ))}

        {!isActive ? (
          <Button
            title={needsPremium ? 'Débloquer avec Premium' : 'Démarrer cette méthode'}
            onPress={handleStart}
            fullWidth
            style={styles.cta}
          />
        ) : (
          <View style={styles.activeBadge}>
            <Ionicons name="checkmark-circle" size={22} color={colors.success} />
            <Text style={styles.activeText}>Programme en cours</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loading: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  hero: { height: 300 },
  back: { position: 'absolute', left: spacing.lg },
  backCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingHorizontal: spacing.lg, marginTop: -spacing.xl },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: { ...typography.display, color: colors.text, fontSize: 30, marginTop: spacing.sm },
  tagline: { ...typography.body, color: colors.accent, marginTop: spacing.xs },
  description: { ...typography.body, color: colors.textSecondary, marginTop: spacing.md, lineHeight: 24 },
  structure: {
    marginTop: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.sm,
  },
  structureItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  structureIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  structureLabel: { ...typography.label, color: colors.text },
  structureMeta: { ...typography.bodySmall, color: colors.textMuted, marginTop: 2 },
  sectionTitle: { ...typography.h2, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.md },
  cta: { marginTop: spacing.lg },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.successMuted,
    borderRadius: radius.lg,
  },
  activeText: { color: colors.success, fontFamily: 'Satoshi-Bold' },
  error: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  errorText: { color: colors.textSecondary },
  });
}
