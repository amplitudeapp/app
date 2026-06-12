import React, { useEffect, useState } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { PostCard } from '../../src/components/community/PostCard';
import { ScreenHeader } from '../../src/components/ui/ScreenHeader';
import { Button } from '../../src/components/ui/Button';
import { TextField } from '../../src/components/ui/TextField';
import { api } from '../../src/services/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { useSubscription } from '../../src/context/SubscriptionContext';
import { CommunityPost } from '../../src/types';
import { spacing, radius} from '../../src/theme';
import { AppColors } from '../../src/theme/colors';
import type { AppShadows } from '../../src/theme/shadows';
import { useThemedStyles } from '../../src/hooks/useThemedStyles';
import { useTheme } from '../../src/context/ThemeContext';
import { useTranslation } from '../../src/context/LocaleContext';

export default function CommunityScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isPremium } = useAuth();
  const { requirePremium } = useSubscription();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [showComposer, setShowComposer] = useState(false);
  const [newPost, setNewPost] = useState('');

  useEffect(() => {
    api.community.getPosts(user?.id).then(setPosts);
  }, [user?.id]);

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
    if (!isPremium && !requirePremium('community')) return;

    const post = await api.community.createPost(user.id, newPost);
    setPosts((prev) => [{ ...post, userName: t('common.you') }, ...prev]);
    setNewPost('');
    setShowComposer(false);
  };

  const openComposer = () => {
    if (!isPremium && !requirePremium('community')) return;
    setShowComposer(true);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.md }]}>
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
          paddingBottom: insets.bottom + 120,
        }}
        showsVerticalScrollIndicator={false}
      >
        {posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            onLike={() => handleLike(post.id)}
            onComment={() => {}}
            onPressProfile={() => router.push(`/community/${post.userId}`)}
          />
        ))}
      </ScrollView>
    </View>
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
