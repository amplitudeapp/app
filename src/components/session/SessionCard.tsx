import React from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  Image,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatDuration } from '../../lib/format';
import { Video } from '../../types';
import { Badge } from '../ui/Card';
import { spacing, radius, typography} from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';

interface SessionCardProps {
  video: Video;
  onPress: () => void;
  completed?: boolean;
  index?: string | number;
  locked?: boolean;
}

export function SessionCard({
  video,
  onPress,
  completed = false,
  index,
  locked = false,
}: SessionCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const isSignature = video.type === 'signature';

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={
        completed
          ? `${video.title}, terminé, ${formatDuration(video.durationSeconds)}`
          : `${video.title}, ${formatDuration(video.durationSeconds)}`
      }
      style={[styles.container, locked && styles.containerLocked]}
    >
      <View style={styles.thumbnailWrap}>
        <Image source={{ uri: video.thumbnailUrl }} style={[styles.thumbnail, locked && styles.thumbnailLocked]} />
        {locked ? (
          <View style={styles.lockOverlay}>
            <Ionicons name="lock-closed" size={20} color={colors.white} />
          </View>
        ) : null}
      </View>
      <View style={styles.info}>
        <View style={styles.header}>
          <Badge
            label={isSignature ? 'Cours signature' : `Training ${index ?? ''}`}
            variant={isSignature ? 'accent' : 'default'}
          />
        </View>
        <Text style={styles.title} numberOfLines={2}>{video.title}</Text>
        <View style={styles.metaRow}>
          <View style={styles.durationPill}>
            <Ionicons name="time-outline" size={12} color={colors.textMuted} />
            <Text style={styles.duration}>{formatDuration(video.durationSeconds)}</Text>
          </View>
          {!isSignature && (
            <Text style={styles.format}>Silencieux</Text>
          )}
        </View>
      </View>
      <View style={[styles.playCircle, completed && styles.playCircleDone, locked && styles.playCircleLocked]}>
        <Ionicons
          name={locked ? 'lock-closed' : completed ? 'checkmark' : 'play'}
          size={locked ? 16 : completed ? 22 : 16}
          color={colors.textInverse}
        />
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
    containerLocked: {
      opacity: 0.82,
    },
    thumbnailWrap: {
      position: 'relative',
    },
    thumbnail: {
      width: 96,
      height: 96,
      borderRadius: radius.md,
    },
    thumbnailLocked: {
      opacity: 0.55,
    },
    lockOverlay: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: radius.md,
      backgroundColor: 'rgba(0,0,0,0.35)',
      alignItems: 'center',
      justifyContent: 'center',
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
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.sm,
    },
    durationPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: radius.full,
    },
    duration: {
      ...typography.label,
      fontSize: 11,
      color: colors.textMuted,
    },
    format: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    playCircle: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.accent,
    },
    playCircleDone: {
      backgroundColor: colors.success,
      ...shadows.sm,
    },
    playCircleLocked: {
      backgroundColor: colors.textMuted,
      ...shadows.sm,
    },
  });
}
