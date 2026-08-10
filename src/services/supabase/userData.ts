import { getSupabase } from '../../lib/supabase';
import {
  mapSessionLog,
  mapWorkoutSetLog,
  mapMeasurement,
  mapCommunityPost,
  mapCommunityComment,
  mapCommunityMemberProfile,
  mapScheduledSession,
} from '../../lib/mappers';
import {
  SessionLog,
  WorkoutSetLog,
  WorkoutSetLogInput,
  ProgressMeasurement,
  CommunityPost,
  CommunityComment,
  CommunityMemberProfile,
  NotificationPreferences,
  ScheduledSession,
} from '../../types';
import { assertSupabaseConfigured } from '../../lib/config';
import { resolveDeletableStoragePath } from '../../lib/progressPhotoDelete';
import { removeSharedCommunityPhoto } from '../../lib/communityPhotoShare';

export const userDataService = {
  async getSessionLogs(userId: string): Promise<SessionLog[]> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data, error } = await sb
      .from('session_logs')
      .select('*')
      .eq('user_id', userId)
      .order('completed_at', { ascending: false });

    if (error) throw error;
    const logs = (data ?? []).map(mapSessionLog);
    return userDataService.attachWorkoutSets(logs);
  },

  async getSessionLogById(userId: string, sessionLogId: string): Promise<SessionLog | null> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data, error } = await sb
      .from('session_logs')
      .select('*')
      .eq('id', sessionLogId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    const [log] = await userDataService.attachWorkoutSets([mapSessionLog(data)]);
    return log ?? null;
  },

  /**
   * Sets recorded the last time this video was trained. Looks a few sessions
   * back because a session can be completed without logging any set — we want
   * the last one that actually holds numbers.
   */
  async getLastWorkoutSetsForVideo(userId: string, videoId: string): Promise<WorkoutSetLog[]> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;

    const { data, error } = await sb
      .from('session_logs')
      .select('*')
      .eq('user_id', userId)
      .eq('video_id', videoId)
      .order('completed_at', { ascending: false })
      .limit(5);

    if (error) throw error;
    if (!data?.length) return [];

    const logs = await userDataService.attachWorkoutSets(data.map(mapSessionLog));
    return logs.find((log) => (log.workoutSets?.length ?? 0) > 0)?.workoutSets ?? [];
  },

  async attachWorkoutSets(logs: SessionLog[]): Promise<SessionLog[]> {
    if (logs.length === 0) return logs;

    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const logIds = logs.map((log) => log.id);

    const { data: sets, error } = await sb
      .from('workout_set_logs')
      .select('*')
      .in('session_log_id', logIds)
      .order('set_number');

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return logs;
      }
      throw error;
    }

    const setsByLog = new Map<string, ReturnType<typeof mapWorkoutSetLog>[]>();
    for (const row of sets ?? []) {
      const mapped = mapWorkoutSetLog(row);
      const existing = setsByLog.get(mapped.sessionLogId) ?? [];
      existing.push(mapped);
      setsByLog.set(mapped.sessionLogId, existing);
    }

    return logs.map((log) => ({
      ...log,
      workoutSets: setsByLog.get(log.id) ?? [],
    }));
  },

  async logSession(log: Omit<SessionLog, 'id'>): Promise<SessionLog> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data, error } = await sb
      .from('session_logs')
      .insert({
        user_id: log.userId,
        video_id: log.videoId,
        program_id: log.programId || null,
        completed_at: log.completedAt,
        duration_seconds: log.durationSeconds,
        notes: log.notes,
      })
      .select('*')
      .single();

    if (error) throw error;
    return mapSessionLog(data);
  },

  async logSessionWithWorkoutSets(
    log: Omit<SessionLog, 'id' | 'workoutSets'>,
    sets: WorkoutSetLogInput[]
  ): Promise<SessionLog> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;

    const { data: sessionRow, error: sessionError } = await sb
      .from('session_logs')
      .insert({
        user_id: log.userId,
        video_id: log.videoId,
        program_id: log.programId || null,
        completed_at: log.completedAt,
        duration_seconds: log.durationSeconds,
        notes: log.notes,
      })
      .select('*')
      .single();

    if (sessionError) throw sessionError;

    if (sets.length > 0) {
      const { error: setsError } = await sb.from('workout_set_logs').insert(
        sets.map((set) => ({
          session_log_id: sessionRow.id,
          exercise_id: set.exerciseId,
          set_number: set.setNumber,
          target_reps: set.targetReps,
          reps: set.reps,
          weight_kg: set.weightKg,
          completed: set.completed,
        }))
      );

      if (setsError) {
        if (setsError.code === '23503') {
          throw new Error(
            'Les exercices de ce training ne sont pas synchronisés dans Supabase. Exécutez le seed video_exercises.'
          );
        }
        throw setsError;
      }
    }

    const workoutSets = sets.length
      ? (
          await sb
            .from('workout_set_logs')
            .select('*')
            .eq('session_log_id', sessionRow.id)
            .order('set_number')
        ).data?.map(mapWorkoutSetLog) ?? []
      : [];

    return { ...mapSessionLog(sessionRow), workoutSets };
  },

  async getScheduledSessions(
    userId: string,
    range?: { from?: string; to?: string }
  ): Promise<ScheduledSession[]> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;

    let query = sb
      .from('scheduled_sessions')
      .select('id, user_id, video_id, program_id, scheduled_date, status, created_at, videos(title, type)')
      .eq('user_id', userId)
      .neq('status', 'cancelled')
      .order('scheduled_date', { ascending: true });

    // Apply each bound independently: a partial range (e.g. { from } with no
    // { to }) must NOT send `undefined` to PostgREST, which errors with
    // "invalid input syntax for type date: undefined" and made the whole
    // calendar fetch throw (so no planned session ever loaded).
    if (range?.from) {
      query = query.gte('scheduled_date', range.from);
    }
    if (range?.to) {
      query = query.lte('scheduled_date', range.to);
    }

    const { data, error } = await query;
    if (error) throw error;

    return (data ?? []).map((row) => {
      const video = Array.isArray(row.videos) ? row.videos[0] : row.videos;
      return mapScheduledSession({
        id: row.id,
        user_id: row.user_id,
        video_id: row.video_id,
        program_id: row.program_id,
        scheduled_date: row.scheduled_date,
        status: row.status,
        created_at: row.created_at,
        video_title: video?.title,
        video_type: video?.type,
      });
    });
  },

  async scheduleSession(
    userId: string,
    input: { videoId: string; programId?: string; scheduledDate: string }
  ): Promise<ScheduledSession> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data, error } = await sb
      .from('scheduled_sessions')
      .insert({
        user_id: userId,
        video_id: input.videoId,
        program_id: input.programId || null,
        scheduled_date: input.scheduledDate,
        status: 'planned',
      })
      .select('id, user_id, video_id, program_id, scheduled_date, status, created_at, videos(title, type)')
      .single();

    if (error) throw error;

    const video = Array.isArray(data.videos) ? data.videos[0] : data.videos;
    return mapScheduledSession({
      id: data.id,
      user_id: data.user_id,
      video_id: data.video_id,
      program_id: data.program_id,
      scheduled_date: data.scheduled_date,
      status: data.status,
      created_at: data.created_at,
      video_title: video?.title,
      video_type: video?.type,
    });
  },

  async deleteScheduledSession(userId: string, scheduledId: string): Promise<void> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { error } = await sb
      .from('scheduled_sessions')
      .delete()
      .eq('id', scheduledId)
      .eq('user_id', userId);

    if (error) throw error;
  },

  async completeScheduledSession(userId: string, scheduledId: string): Promise<void> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { error } = await sb
      .from('scheduled_sessions')
      .update({ status: 'completed' })
      .eq('id', scheduledId)
      .eq('user_id', userId);

    if (error) throw error;
  },

  async getMeasurements(userId: string): Promise<ProgressMeasurement[]> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data, error } = await sb
      .from('progress_measurements')
      .select('*')
      .eq('user_id', userId)
      .order('recorded_at');

    if (error) throw error;
    return (data ?? []).map(mapMeasurement);
  },

  async addMeasurement(
    userId: string,
    data: Omit<ProgressMeasurement, 'id' | 'userId'>
  ): Promise<ProgressMeasurement> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data: row, error } = await sb
      .from('progress_measurements')
      .insert({
        user_id: userId,
        method_id: data.methodId ?? null,
        type: data.type,
        label: data.label,
        value: data.value,
        unit: data.unit,
        recorded_at: data.recordedAt,
        photo_url: data.photoUrl ?? null,
        points: data.points ?? null,
      })
      .select('*')
      .single();

    if (error) throw error;
    return mapMeasurement(row);
  },

  /**
   * Supprime une mesure et la photo qui va avec.
   *
   * Le fichier part en premier : si la ligne était supprimée d'abord et que le
   * stockage échouait, il resterait un fichier que plus rien ne référence, donc
   * invisible et impossible à nettoyer depuis l'app. Dans l'ordre inverse, un
   * échec laisse une mesure sans photo — visible, et l'utilisateur peut
   * réessayer.
   *
   * La copie éventuellement partagée dans « community-photos » n'est pas
   * touchée : elle a été publiée volontairement, la retirer est une autre
   * action, avec son propre consentement.
   */
  async deleteMeasurement(userId: string, measurementId: string): Promise<void> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;

    const { data: row, error: readError } = await sb
      .from('progress_measurements')
      .select('photo_url')
      .eq('id', measurementId)
      .eq('user_id', userId)
      .maybeSingle();

    if (readError) throw readError;
    if (!row) return;

    const path = resolveDeletableStoragePath(row.photo_url);
    if (path) {
      const { error: storageError } = await sb.storage.from('progress-photos').remove([path]);
      // Un fichier déjà absent ne doit pas empêcher de retirer la mesure.
      if (storageError) {
        console.warn('[measurements] photo delete failed:', storageError.message);
      }
    }

    const { error } = await sb
      .from('progress_measurements')
      .delete()
      .eq('id', measurementId)
      .eq('user_id', userId);

    if (error) throw error;
  },

  async getCommunityPosts(userId?: string): Promise<CommunityPost[]> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data: posts, error } = await sb
      .from('community_posts')
      .select('id, user_id, content, image_url, program_title, session_title, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;
    if (!posts?.length) return [];

    const postIds = posts.map((p) => p.id);
    const userIds = [...new Set(posts.map((p) => p.user_id))];

    const [{ data: profiles }, { data: likes }, { data: comments }] = await Promise.all([
      sb
        .from('profiles')
        .select('id, first_name, last_name, avatar_url, email, share_stats_community')
        .in('id', userIds),
      sb.from('community_likes').select('post_id, user_id').in('post_id', postIds),
      sb.from('community_comments').select('post_id').in('post_id', postIds),
    ]);

    const profileMap = new Map(profiles?.map((p) => [p.id, p]) ?? []);

    return posts.map((p) => {
      const profile = profileMap.get(p.user_id);
      const userName = profile?.first_name?.trim()
        ? profile.first_name.trim()
        : profile?.email?.split('@')[0] ?? 'Utilisateur';

      return mapCommunityPost({
        ...p,
        user_name: userName,
        user_avatar_url: profile?.avatar_url,
        share_stats_community: profile?.share_stats_community ?? false,
        likes: likes?.filter((l) => l.post_id === p.id).length ?? 0,
        comments_count: comments?.filter((c) => c.post_id === p.id).length ?? 0,
        liked_by_me: userId ? likes?.some((l) => l.post_id === p.id && l.user_id === userId) : false,
      });
    });
  },

  async getCommunityMemberProfile(userId: string): Promise<CommunityMemberProfile | null> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data, error } = await sb
      .from('profiles')
      .select('id, first_name, last_name, avatar_url, share_stats_community')
      .eq('id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;
    return mapCommunityMemberProfile(data);
  },

  async getSharedProgressMeasurements(userId: string): Promise<ProgressMeasurement[]> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data: profile, error: profileError } = await sb
      .from('profiles')
      .select('share_stats_community')
      .eq('id', userId)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!profile?.share_stats_community) return [];

    const { data, error } = await sb
      .from('progress_measurements')
      .select('*')
      .eq('user_id', userId)
      .order('recorded_at', { ascending: false });

    if (error) throw error;
    return (data ?? []).map(mapMeasurement);
  },

  async createPost(
    userId: string,
    content: string,
    meta?: {
      programTitle?: string;
      sessionTitle?: string;
      imageUrl?: string;
      measurementId?: string;
    }
  ): Promise<CommunityPost> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data, error } = await sb
      .from('community_posts')
      .insert({
        user_id: userId,
        content,
        program_title: meta?.programTitle,
        session_title: meta?.sessionTitle,
        image_url: meta?.imageUrl,
        measurement_id: meta?.measurementId ?? null,
      })
      .select('*')
      .single();

    if (error) throw error;
    return mapCommunityPost({ ...data, user_name: 'Vous', likes: 0, comments_count: 0 });
  },

  /** Identifiant de la publication issue de cette mesure, s'il y en a une. */
  async findPostForMeasurement(userId: string, measurementId: string): Promise<string | null> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;

    const { data } = await sb
      .from('community_posts')
      .select('id')
      .eq('user_id', userId)
      .eq('measurement_id', measurementId)
      .maybeSingle();

    return data?.id ?? null;
  },

  /**
   * Retire une publication et la copie publique de sa photo.
   *
   * Les commentaires et les likes partent d'eux-mêmes (ON DELETE CASCADE). La
   * photo, elle, doit être retirée explicitement : son URL publique resterait
   * atteignable indéfiniment sinon, alors que le post a disparu.
   */
  async deletePost(userId: string, postId: string): Promise<void> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;

    const { data: post, error: readError } = await sb
      .from('community_posts')
      .select('image_url')
      .eq('id', postId)
      .eq('user_id', userId)
      .maybeSingle();

    if (readError) throw readError;
    if (!post) return;

    if (post.image_url) {
      try {
        await removeSharedCommunityPhoto(post.image_url);
      } catch (error) {
        // Un fichier déjà absent ne doit pas empêcher de retirer la publication.
        console.warn('[community] shared photo delete failed:', error);
      }
    }

    const { error } = await sb
      .from('community_posts')
      .delete()
      .eq('id', postId)
      .eq('user_id', userId);

    if (error) throw error;
  },

  async toggleLike(userId: string, postId: string): Promise<void> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data: existing } = await sb
      .from('community_likes')
      .select('*')
      .eq('user_id', userId)
      .eq('post_id', postId)
      .maybeSingle();

    if (existing) {
      await sb.from('community_likes').delete().eq('user_id', userId).eq('post_id', postId);
    } else {
      await sb.from('community_likes').insert({ user_id: userId, post_id: postId });
    }
  },

  async getPostComments(postId: string): Promise<CommunityComment[]> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data: comments, error } = await sb
      .from('community_comments')
      .select('id, post_id, user_id, content, created_at')
      .eq('post_id', postId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    if (!comments?.length) return [];

    const userIds = [...new Set(comments.map((comment) => comment.user_id))];
    const { data: profiles } = await sb
      .from('profiles')
      .select('id, first_name, last_name, avatar_url, email')
      .in('id', userIds);

    const profileMap = new Map(profiles?.map((profile) => [profile.id, profile]) ?? []);

    return comments.map((comment) => {
      const profile = profileMap.get(comment.user_id);
      const userName = profile?.first_name?.trim()
        ? profile.first_name.trim()
        : profile?.email?.split('@')[0] ?? 'Utilisateur';

      return mapCommunityComment({
        ...comment,
        user_name: userName,
        user_avatar_url: profile?.avatar_url,
      });
    });
  },

  async addComment(
    userId: string,
    postId: string,
    content: string
  ): Promise<CommunityComment> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const trimmed = content.trim();
    if (!trimmed) throw new Error('Comment cannot be empty');

    const { data, error } = await sb
      .from('community_comments')
      .insert({
        user_id: userId,
        post_id: postId,
        content: trimmed,
      })
      .select('id, post_id, user_id, content, created_at')
      .single();

    if (error) throw error;

    const { data: profile } = await sb
      .from('profiles')
      .select('first_name, last_name, avatar_url, email')
      .eq('id', userId)
      .maybeSingle();

    const userName = profile?.first_name?.trim()
      ? profile.first_name.trim()
      : profile?.email?.split('@')[0] ?? 'Utilisateur';

    return mapCommunityComment({
      ...data,
      user_name: userName,
      user_avatar_url: profile?.avatar_url,
    });
  },

  async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    const defaults: NotificationPreferences = {
      sessionReminders: true,
      weeklyRecap: true,
      communityUpdates: true,
      programUpdates: true,
      methodReminders: true,
      premiumPrompts: true,
      reminderTime: '18:00',
    };

    assertSupabaseConfigured();
    const sb = getSupabase()!;
    const { data, error } = await sb.from('notification_preferences').select('*').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    if (!data) return defaults;

    return {
      sessionReminders: data.session_reminders,
      weeklyRecap: data.weekly_recap,
      communityUpdates: data.community_updates,
      programUpdates: data.program_updates,
      methodReminders: data.method_reminders ?? true,
      premiumPrompts: data.premium_prompts ?? true,
      reminderTime: data.reminder_time,
    };
  },

  async saveNotificationPreferences(userId: string, prefs: NotificationPreferences): Promise<void> {
    assertSupabaseConfigured();
    const sb = getSupabase()!;
    await sb.from('notification_preferences').upsert({
      user_id: userId,
      session_reminders: prefs.sessionReminders,
      weekly_recap: prefs.weeklyRecap,
      community_updates: prefs.communityUpdates,
      program_updates: prefs.programUpdates,
      method_reminders: prefs.methodReminders,
      premium_prompts: prefs.premiumPrompts,
      reminder_time: prefs.reminderTime,
    });
  },
};
