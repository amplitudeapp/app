import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResponsive } from '../../src/hooks/useResponsive';
import { Ionicons } from '@expo/vector-icons';
import { PostCard } from '../../src/components/community/PostCard';
import { PostCommentsSheet } from '../../src/components/community/PostCommentsSheet';
import { ScreenHeader } from '../../src/components/ui/ScreenHeader';
import { Button } from '../../src/components/ui/Button';
import { TextField } from '../../src/components/ui/TextField';
import { api } from '../../src/services/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { CommunityPost } from '../../src/types';
import { spacing, radius} from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';
import { KeyboardDismissAccessory } from '../../src/components/ui/KeyboardDismissToolbar';

export default function CommunityScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isTablet } = useResponsive();
  const { user } = useAuth();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [showComposer, setShowComposer] = useState(false);
  const [newPost, setNewPost] = useState('');
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null);

  useEffect(() => {
    api.community.getPosts(user?.id).then(setPosts);
  }, [user?.id]);

  /** Retirer une publication est définitif : on le fait confirmer. */
  const confirmDeletePost = (postId: string) => {
    Alert.alert(t('community.deletePostTitle'), t('community.deletePostBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('community.deletePostAction'),
        style: 'destructive',
        onPress: () => void deletePost(postId),
      },
    ]);
  };

  const deletePost = async (postId: string) => {
    if (!user) return;
    try {
      await api.community.deletePost(user.id, postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch {
      Alert.alert(t('common.error'), t('community.deletePostFailed'));
    }
  };

  const handleLike = async (postId: string) => {
    if (!user) return;
    await api.community.toggleLike(user.id, postId);
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              likedByMe: !p.likedByMe,
              likes: p.likedByMe ? p.likes - 1 : p.likes + 1,
            }
          : p
      )
    );
  };

  const handlePublish = async () => {
    if (!newPost.trim() || !user) return;

    const post = await api.community.createPost(user.id, newPost);
    setPosts((prev) => [{ ...post, userName: t('common.you') }, ...prev]);
    setNewPost('');
    setShowComposer(false);
  };

  const openComposer = () => {
    setShowComposer(true);
  };

  const openComments = (postId: string) => {
    if (!user) return;
    setCommentsPostId(postId);
  };

  const handleCommentAdded = (postId: string) => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? { ...post, commentsCount: post.commentsCount + 1 }
          : post
      )
    );
  };

  const commentsPost = posts.find((post) => post.id === commentsPostId) ?? null;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top + spacing.md }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top}
    >
      <KeyboardDismissAccessory />
      <View style={styles.header}>
        <ScreenHeader
          title={t('community.title')}
          large
          right={
            <TouchableOpacity onPress={openComposer} style={styles.composeBtn}>
              <Ionicons name="add" size={24} color={colors.textInverse} />
            </TouchableOpacity>
          }
        />
      </View>

      {showComposer && (
        <View style={styles.composer}>
          <TextField
            value={newPost}
            onChangeText={setNewPost}
            placeholder={t('community.placeholder')}
            multiline
            containerStyle={styles.composerField}
          />
          <Button title={t('community.publish')} onPress={handlePublish} size="md" />
        </View>
      )}

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: isTablet ? spacing.xl : insets.bottom + 120,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        {posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            onLike={() => handleLike(post.id)}
            onComment={() => openComments(post.id)}
            onPressProfile={() => router.push(`/community/${post.userId}`)}
            onDelete={post.userId === user?.id ? () => confirmDeletePost(post.id) : undefined}
          />
        ))}
      </ScrollView>

      <PostCommentsSheet
        visible={commentsPostId !== null}
        post={commentsPost}
        userId={user?.id}
        onClose={() => setCommentsPostId(null)}
        onCommentAdded={handleCommentAdded}
      />
    </KeyboardAvoidingView>
  );
}

function createStyles(colors: AppColors, shadows: AppShadows) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.lg },
  composeBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.accent,
  },
  composer: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  composerField: {
    marginBottom: 0,
  },
  });
}
