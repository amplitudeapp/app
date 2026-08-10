import React from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RemoteImage } from '../ui/RemoteImage';
import { formatDuration } from '../../lib/format';
import type { CourseProgress } from '../../lib/programProgress';
import { Video } from '../../types';
import { Badge } from '../ui/Card';
import { spacing, radius, typography} from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LocaleContext';

interface SessionCardProps {
  video: Video;
  onPress: () => void;
  completed?: boolean;
  index?: string | number;
  /** Icône d’action à droite (planification calendrier, etc.) */
  actionIcon?: 'play' | 'add-circle';
  busy?: boolean;
  /**
   * Avancement propre à ce cours (« Semaine 2/4 »). Absent quand aucune durée
   * conseillée n’a été renseignée : on n’affiche alors rien.
   */
  courseProgress?: CourseProgress | null;
}

export function SessionCard({
  video,
  onPress,
  completed = false,
  index,
  actionIcon = 'play',
  busy = false,
  courseProgress = null,
}: SessionCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const isSignature = video.type === 'signature';
  const isMobility = video.type === 'mobility';
  const badgeLabel = isSignature
    ? 'Cours signature'
    : isMobility
      ? 'Mobilité / Échauffement'
      : `Training ${index ?? ''}`;
  const badgeVariant = isSignature || isMobility ? 'accent' : 'default';
  const durationLabel = formatDuration(video.durationSeconds);
  const equipmentLabel = video.requiresEquipment ? 'avec matériel' : '';
  const accessibilityExtra = [durationLabel, equipmentLabel].filter(Boolean).join(', ');

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={
        completed
          ? `${video.title}, terminé${accessibilityExtra ? `, ${accessibilityExtra}` : ''}`
          : `${video.title}${accessibilityExtra ? `, ${accessibilityExtra}` : ''}`
      }
      style={styles.container}
    >
      <View style={styles.thumbnailWrap}>
        <RemoteImage uri={video.thumbnailUrl} style={styles.thumbnail} />
      </View>
      <View style={styles.info}>
        <View style={styles.header}>
          <Badge
            label={badgeLabel}
            variant={badgeVariant}
          />
        </View>
        <Text style={styles.title} numberOfLines={2}>{video.title}</Text>
        {/* Le niveau est propre à chaque cours, pas à la rubrique. En ligne
            plutôt qu'en badge : « Débutants / intermédiaires » passait sur deux
            lignes et faisait gonfler toute la carte. */}
        {video.level ? (
          <Text style={styles.level} numberOfLines={1}>
            {t(`library.levels.${video.level}`)}
          </Text>
        ) : null}
        {durationLabel || video.requiresEquipment || courseProgress ? (
          <View style={styles.metaRow}>
            {durationLabel ? (
              <View style={styles.metaPill}>
                <Ionicons name="time-outline" size={12} color={colors.textMuted} />
                <Text style={styles.metaText}>{durationLabel}</Text>
              </View>
            ) : null}
            {courseProgress ? (
              <View style={styles.metaPill}>
                <Ionicons name="calendar-outline" size={12} color={colors.textMuted} />
                <Text style={styles.metaText}>
                  {`Semaine ${courseProgress.currentWeek}/${courseProgress.totalWeeks}`}
                </Text>
              </View>
            ) : null}
            {video.requiresEquipment ? (
              <View
                style={styles.metaPill}
                accessibilityLabel="Matériel requis"
                accessibilityRole="image"
              >
                <Ionicons name="barbell-outline" size={12} color={colors.textMuted} />
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={[styles.playCircle, completed && styles.playCircleDone]}>
        {busy ? (
          <ActivityIndicator size="small" color={colors.textInverse} />
        ) : (
          <Ionicons
            name={completed ? 'checkmark' : actionIcon}
            size={completed ? 22 : 16}
            color={colors.textInverse}
          />
        )}
      </View>
    </TouchableOpacity>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    container: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      overflow: 'hidden',
      marginBottom: spacing.sm,
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      ...shadows.sm,
    },
    thumbnailWrap: {
      position: 'relative',
    },
    thumbnail: {
      width: 96,
      height: 96,
      borderRadius: radius.md,
    },
    info: {
      flex: 1,
      minWidth: 0,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
    },
    title: {
      ...typography.label,
      color: colors.text,
      fontSize: 15,
      lineHeight: 22,
    },
    level: {
      ...typography.bodySmall,
      color: colors.accentText,
      fontSize: 12,
      marginTop: 2,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.sm,
    },
    metaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: radius.full,
    },
    metaText: {
      ...typography.label,
      fontSize: 11,
      color: colors.textMuted,
    },
    playCircle: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      backgroundColor: colors.playButtonBg,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.accent,
    },
    playCircleDone: {
      backgroundColor: colors.success,
      ...shadows.sm,
    },
  });
}
