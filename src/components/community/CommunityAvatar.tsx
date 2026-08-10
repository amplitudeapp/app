import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { RemoteImage } from '../ui/RemoteImage';
import { radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import { useThemedStyles } from '../../hooks/useThemedStyles';

interface CommunityAvatarProps {
  name: string;
  /** Photo de profil du membre — absente tant qu'il n'en a pas choisi une. */
  avatarUrl?: string;
  size: number;
  /** Fond du cercle quand on retombe sur l'initiale. */
  fallbackColor: string;
}

/**
 * Photo de profil d'un membre dans la Communauté, avec repli sur son initiale.
 *
 * Sans la photo, le fil perd l'essentiel de son humanité : c'est précisément ce
 * que Mylène signalait. La donnée était déjà chargée de bout en bout, seuls les
 * composants l'ignoraient.
 */
export function CommunityAvatar({ name, avatarUrl, size, fallbackColor }: CommunityAvatarProps) {
  const styles = useThemedStyles(createStyles);
  const shape = { width: size, height: size, borderRadius: radius.full };

  if (avatarUrl) {
    return <RemoteImage uri={avatarUrl} style={shape} />;
  }

  return (
    <View style={[shape, styles.fallback, { backgroundColor: fallbackColor }]}>
      <Text style={[styles.initial, { fontSize: Math.round(size * 0.4) }]}>
        {(name.trim() || '?').charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

function createStyles(colors: AppColors) {
  return StyleSheet.create({
    fallback: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    initial: {
      ...typography.label,
      color: colors.textInverse,
      fontFamily: 'Satoshi-Bold',
    },
  });
}
