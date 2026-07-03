import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatDistanceToNow } from 'date-fns';
import { Button } from '../ui/Button';
import { TextField } from '../ui/TextField';
import { AndroidKeyboardToolbar, KeyboardDismissAccessory } from '../ui/KeyboardDismissToolbar';
import { api } from '../../services/api/client';
import { CommunityComment, CommunityPost } from '../../types';
import { spacing, radius, typography } from '../../theme';
import { AppColors } from '../../theme/colors';
import type { AppShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../hooks/useThemedStyles';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LocaleContext';

interface PostCommentsSheetProps {
  visible: boolean;
  post: CommunityPost | null;
  userId?: string;
  onClose: () => void;
  onCommentAdded: (postId: string) => void;
}

export function PostCommentsSheet({
  visible,
  post,
  userId,
  onClose,
  onCommentAdded,
}: PostCommentsSheetProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t, dateLocale } = useTranslation();
  const insets = useSafeAreaInsets();
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [draft, setDraft] = useState('');

  const loadComments = useCallback(async () => {
    if (!post) return;
    setLoading(true);
    try {
      const data = await api.community.getPostComments(post.id);
      setComments(data);
    } catch {
      setComments([]);
    } finally {
      setLoading(false);
    }
  }, [post]);

  useEffect(() => {
    if (visible && post) {
      setDraft('');
      loadComments();
    } else if (!visible) {
      setComments([]);
      setDraft('');
    }
  }, [visible, post, loadComments]);

  const handleSubmit = async () => {
    if (!post || !userId || !draft.trim() || submitting) return;

    setSubmitting(true);
    try {
      const comment = await api.community.addComment(userId, post.id, draft.trim());
      setComments((prev) => [...prev, comment]);
      setDraft('');
      onCommentAdded(post.id);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('common.close')} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardWrap}
        >
          <KeyboardDismissAccessory />
          <View
            style={[
              styles.sheet,
              { paddingBottom: insets.bottom + spacing.md },
            ]}
          >
            <View style={styles.handle} />

            <View style={styles.header}>
              <Text style={styles.title}>{t('community.commentsTitle')}</Text>
              <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </Pressable>
            </View>

            {post ? (
              <Text style={styles.postPreview} numberOfLines={2}>
                {post.content}
              </Text>
            ) : null}

            {loading ? (
              <ActivityIndicator color={colors.accentText} style={styles.loader} />
            ) : (
              <ScrollView
                style={styles.list}
                contentContainerStyle={styles.listContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {comments.length === 0 ? (
                  <Text style={styles.empty}>{t('community.noComments')}</Text>
                ) : (
                  comments.map((comment) => (
                    <View key={comment.id} style={styles.commentRow}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {(comment.userName.trim() || '?').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.commentBody}>
                        <View style={styles.commentHeader}>
                          <Text style={styles.commentAuthor}>{comment.userName}</Text>
                          <Text style={styles.commentTime}>
                            {formatDistanceToNow(new Date(comment.createdAt), {
                              addSuffix: true,
                              locale: dateLocale,
                            })}
                          </Text>
                        </View>
                        <Text style={styles.commentContent}>{comment.content}</Text>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            )}

            <View style={styles.composer}>
              <TextField
                value={draft}
                onChangeText={setDraft}
                placeholder={t('community.commentPlaceholder')}
                multiline
                containerStyle={styles.composerField}
              />
              <Button
                title={t('community.commentSubmit')}
                onPress={handleSubmit}
                size="md"
                disabled={!draft.trim() || submitting || !userId}
                loading={submitting}
              />
            </View>
          </View>
          <AndroidKeyboardToolbar />
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
    root: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.overlay,
    },
    keyboardWrap: {
      maxHeight: '85%',
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingTop: spacing.sm,
      paddingHorizontal: spacing.lg,
      maxHeight: '100%',
      ...shadows.lg,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: radius.full,
      backgroundColor: colors.borderSubtle,
      marginBottom: spacing.md,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
    },
    title: {
      ...typography.h3,
      color: colors.text,
    },
    postPreview: {
      ...typography.bodySmall,
      color: colors.textMuted,
      marginBottom: spacing.md,
    },
    loader: {
      marginVertical: spacing.xl,
    },
    list: {
      maxHeight: 320,
    },
    listContent: {
      paddingBottom: spacing.md,
      gap: spacing.md,
    },
    empty: {
      ...typography.body,
      color: colors.textMuted,
      textAlign: 'center',
      paddingVertical: spacing.xl,
    },
    commentRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    avatar: {
      width: 36,
      height: 36,
      borderRadius: radius.full,
      backgroundColor: colors.accentSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      ...typography.label,
      color: colors.accentText,
      fontFamily: 'Satoshi-Bold',
    },
    commentBody: {
      flex: 1,
    },
    commentHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginBottom: spacing.xs,
    },
    commentAuthor: {
      ...typography.label,
      color: colors.text,
      flexShrink: 1,
    },
    commentTime: {
      ...typography.caption,
      color: colors.textMuted,
      fontSize: 11,
    },
    commentContent: {
      ...typography.body,
      color: colors.textSecondary,
      lineHeight: 22,
    },
    composer: {
      gap: spacing.sm,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.borderSubtle,
    },
    composerField: {
      marginBottom: 0,
    },
  });
}
