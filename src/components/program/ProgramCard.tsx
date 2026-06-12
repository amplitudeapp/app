import React from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  Image,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Program } from '../../types';
import { spacing, radius, typography} from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';

const CARD_WIDTH = Dimensions.get('window').width * 0.72;

interface ProgramCardProps {
  program: Program;
  onPress: () => void;
  compact?: boolean;
  horizontal?: boolean;
  locked?: boolean;
}

export function ProgramCard({
  program,
  onPress,
  compact = false,
  horizontal = false,
  locked = false,
}: ProgramCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const subtitleLabel = program.subtitle.split('—')[0].trim();

  if (horizontal) {
    return (
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.9}
        accessibilityRole="button"
        accessibilityLabel={`Programme ${program.title}`}
        style={[styles.horizontalCard, locked && styles.lockedCard]}
      >
        <Image source={{ uri: program.coverImageUrl }} style={[styles.horizontalImage, locked && styles.lockedImage]} />
        {locked ? (
          <View style={styles.lockBadge}>
            <Ionicons name="lock-closed" size={14} color={colors.mediaText} />
            <Text style={styles.lockBadgeText}>Premium</Text>
          </View>
        ) : null}
        <LinearGradient
          colors={['transparent', colors.mediaGradientFadeMid, colors.mediaGradientFade]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.horizontalContent}>
          <View style={styles.pills}>
            <View style={styles.pill}>
              <Text style={styles.pillText}>{program.durationWeeks} sem.</Text>
            </View>
          </View>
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
      style={[styles.container, compact && styles.compact, locked && styles.lockedCard]}
    >
      <Image source={{ uri: program.coverImageUrl }} style={[styles.image, locked && styles.lockedImage]} />
      {locked ? (
        <View style={styles.lockBadge}>
          <Ionicons name="lock-closed" size={14} color={colors.mediaText} />
          <Text style={styles.lockBadgeText}>Premium</Text>
        </View>
      ) : null}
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
            <Text style={styles.tagline}>{program.tagline}</Text>
            <Text style={styles.meta}>
              Cours signature · {program.durationWeeks} semaines
            </Text>
          </>
        )}
      </View>
      <View style={[styles.playBtn, locked && styles.playBtnLocked]}>
        <Ionicons name={locked ? 'lock-closed' : 'play'} size={18} color={colors.mediaText} />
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
      fontSize: 10,
      letterSpacing: 0.5,
      color: colors.mediaText,
      textTransform: 'uppercase',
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
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.accent,
    },
    playBtnLocked: {
      backgroundColor: 'rgba(255,255,255,0.25)',
    },
    lockedCard: {
      opacity: 0.9,
    },
    lockedImage: {
      opacity: 0.65,
    },
    lockBadge: {
      position: 'absolute',
      top: spacing.md,
      left: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.mediaPillBg,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      zIndex: 2,
    },
    lockBadgeText: {
      ...typography.caption,
      fontSize: 10,
      color: colors.mediaText,
      fontFamily: 'Satoshi-Bold',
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
