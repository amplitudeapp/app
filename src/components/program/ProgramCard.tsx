import React from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  StyleSheet,
  Dimensions,
  ViewStyle,
  StyleProp,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { RemoteImage } from '../ui/RemoteImage';
import { Program } from '../../types';
import { spacing, radius, typography} from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { getProgramSubtitleLabel } from '../../lib/programDisplay';

const CARD_WIDTH = Dimensions.get('window').width * 0.72;

interface ProgramCardProps {
  program: Program;
  onPress: () => void;
  compact?: boolean;
  horizontal?: boolean;
  hideDuration?: boolean;
  /** Affiche la description du programme (liste méthode) */
  showDescription?: boolean;
  /** Surcharge de largeur/marges (grille tablette) */
  style?: StyleProp<ViewStyle>;
}

export function ProgramCard({
  program,
  onPress,
  compact = false,
  horizontal = false,
  hideDuration = false,
  showDescription = false,
  style,
}: ProgramCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const subtitleLabel = getProgramSubtitleLabel(program.subtitle);
  // « 12 semaines » n'a de sens que sur un programme structuré. Sur une
  // bibliothèque, ça laisserait croire à un parcours imposé qui n'existe pas.
  const showDuration = !hideDuration && program.tracksProgress && program.durationWeeks > 0;

  if (horizontal) {
    return (
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.9}
        accessibilityRole="button"
        accessibilityLabel={`Programme ${program.title}`}
        style={styles.horizontalCard}
      >
        <RemoteImage uri={program.coverImageUrl} style={styles.horizontalImage} />
        <LinearGradient
          colors={['transparent', colors.mediaGradientFadeMid, colors.mediaGradientFade]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.horizontalContent}>
          {showDuration && (
            <View style={styles.pills}>
              <View style={styles.pill}>
                <Text style={styles.pillText}>{program.durationWeeks} sem.</Text>
              </View>
            </View>
          )}
          <Text style={styles.horizontalTitle}>{program.title}</Text>
          <Text style={styles.horizontalDesc} numberOfLines={2}>{program.description}</Text>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={`Programme ${program.title}`}
      style={[styles.container, compact && styles.compact, style]}
    >
      <RemoteImage uri={program.coverImageUrl} style={styles.image} />
      <LinearGradient
        colors={['transparent', colors.mediaGradientFadeMid, colors.mediaGradientFade]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.content}>
        <View style={styles.subtitleBadge}>
          <Text style={styles.subtitleBadgeText}>{subtitleLabel}</Text>
        </View>
        <Text style={styles.title}>{program.title}</Text>
        {!compact && (
          <>
            {showDescription && program.description?.trim() ? (
              <Text style={styles.description} numberOfLines={4}>
                {program.description}
              </Text>
            ) : program.tagline ? (
              <Text style={styles.tagline}>{program.tagline}</Text>
            ) : null}
            {showDuration && (
              <Text style={styles.meta}>
                Cours signature · {program.durationWeeks} semaines
              </Text>
            )}
          </>
        )}
      </View>
      <View style={styles.playBtn}>
        <Ionicons name="play" size={18} color={colors.playButtonIcon} />
      </View>
    </TouchableOpacity>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    container: {
      borderRadius: radius.lg,
      overflow: 'hidden',
      height: 240,
      marginBottom: spacing.md,
      ...shadows.md,
    },
    compact: { height: 180 },
    image: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' },
    content: {
      flex: 1,
      justifyContent: 'flex-end',
      padding: spacing.lg,
    },
    subtitleBadge: {
      alignSelf: 'flex-start',
      backgroundColor: colors.mediaPillBg,
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.full,
    },
    subtitleBadgeText: {
      ...typography.caption,
      fontSize: 11,
      letterSpacing: 0.2,
      color: colors.mediaText,
      textTransform: 'none',
    },
    title: {
      ...typography.h2,
      color: colors.mediaText,
      marginTop: spacing.sm,
    },
    tagline: {
      ...typography.bodySmall,
      color: colors.mediaTextSecondary,
      marginTop: spacing.xs,
    },
    description: {
      ...typography.bodySmall,
      color: colors.mediaTextSecondary,
      marginTop: spacing.xs,
      lineHeight: 20,
    },
    meta: {
      ...typography.caption,
      color: colors.mediaText,
      marginTop: spacing.sm,
      textTransform: 'none',
      letterSpacing: 0,
      fontSize: 12,
      opacity: 0.9,
    },
    playBtn: {
      position: 'absolute',
      top: spacing.md,
      right: spacing.md,
      width: 44,
      height: 44,
      borderRadius: radius.full,
      backgroundColor: colors.playButtonBg,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.accent,
    },
    horizontalCard: {
      width: CARD_WIDTH,
      height: 220,
      borderRadius: radius.lg,
      overflow: 'hidden',
      marginRight: spacing.md,
      backgroundColor: colors.surface,
      ...shadows.md,
    },
    horizontalImage: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' },
    horizontalContent: {
      flex: 1,
      justifyContent: 'flex-end',
      padding: spacing.md,
    },
    horizontalTitle: {
      ...typography.h3,
      color: colors.mediaText,
      marginTop: spacing.sm,
    },
    horizontalDesc: {
      ...typography.bodySmall,
      color: colors.mediaTextSecondary,
      marginTop: spacing.xs,
      lineHeight: 18,
    },
    pills: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    pill: {
      backgroundColor: colors.mediaPillBg,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
    },
    pillText: {
      ...typography.label,
      fontSize: 11,
      color: colors.mediaText,
    },
  });
}
