import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import { CommunityPost } from '../../types';
import { spacing, radius, typography} from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';

import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';

interface PostCardProps {
  post: CommunityPost;
  onLike: () => void;
  onComment: () => void;
  onPressProfile?: () => void;
}

export function PostCard({ post, onLike, onComment, onPressProfile }: PostCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const timeAgo = formatDistanceToNow(new Date(post.createdAt), {
    addSuffix: true,
    locale: fr,
  });

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.header}
        onPress={onPressProfile}
        disabled={!onPressProfile}
        activeOpacity={onPressProfile ? 0.7 : 1}
        accessibilityRole={onPressProfile ? 'button' : undefined}
        accessibilityLabel={`Profil de ${post.userName}`}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(post.userName.trim() || '?').charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.headerInfo}>
          <View style={styles.nameRow}>
            <Text style={styles.userName}>{post.userName}</Text>
            {post.userSharesStats && (
              <Ionicons name="stats-chart" size={14} color={colors.accentText} />
            )}
          </View>
          <Text style={styles.time}>{timeAgo}</Text>
        </View>
        {onPressProfile && (
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        )}
      </TouchableOpacity>

      {post.programTitle && (
        <View style={styles.programTag}>
          <Ionicons name="fitness" size={12} color={colors.accentText} />
          <Text style={styles.programText}>
            {post.programTitle}
            {post.sessionTitle ? ` · ${post.sessionTitle}` : ''}
          </Text>
        </View>
      )}

      <Text style={styles.content}>{post.content}</Text>

      {post.imageUrl && (
        <Image source={{ uri: post.imageUrl }} style={styles.image} />
      )}

      <View style={styles.actions}>
        <TouchableOpacity onPress={onLike} style={styles.actionBtn}>
          <Ionicons
            name={post.likedByMe ? 'heart' : 'heart-outline'}
            size={20}
            color={post.likedByMe ? colors.coral : colors.textSecondary}
          />
          <Text style={styles.actionText}>{post.likes}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onComment} style={styles.actionBtn}>
          <Ionicons name="chatbubble-outline" size={20} color={colors.textSecondary} />
          <Text style={styles.actionText}>{post.commentsCount}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    container: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      marginBottom: spacing.md,
      ...shadows.sm,
    },
    header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { ...typography.label, color: colors.textInverse, fontSize: 18, fontFamily: 'Satoshi-Bold' },
    headerInfo: { flex: 1, marginLeft: spacing.sm },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    userName: { ...typography.label, color: colors.text },
    time: { ...typography.bodySmall, color: colors.textMuted, fontSize: 12 },
    programTag: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.sm },
    programText: { fontSize: 12, color: colors.accentText, fontFamily: 'Satoshi-Medium' },
    content: { ...typography.body, color: colors.text, lineHeight: 24 },
    image: {
      width: '100%',
      // Progress photos are portrait; a fixed 200px height cropped them badly.
      aspectRatio: 3 / 4,
      borderRadius: radius.md,
      marginTop: spacing.sm,
    },
    actions: { flexDirection: 'row', marginTop: spacing.md, gap: spacing.md },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.full,
    },
    actionText: { color: colors.textSecondary, fontSize: 14, fontFamily: 'Satoshi-Medium' },
  });
}
