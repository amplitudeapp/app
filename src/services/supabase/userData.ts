import { getSupabase } from '../../lib/supabase';
import {
  mapSessionLog,
  mapWorkoutSetLog,
  mapMeasurement,
  mapCommunityPost,
  mapCommunityMemberProfile,
} from '../../lib/mappers';
import {
  SessionLog,
  WorkoutSetLogInput,
  ProgressMeasurement,
  CommunityPost,
  CommunityMemberProfile,
  NotificationPreferences,
} from '../../types';
import { assertSupabaseConfigured } from '../../lib/config';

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
        program_id: log.programId,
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
        program_id: log.programId,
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
        type: data.type,
        label: data.label,
        value: data.value,
        unit: data.unit,
        recorded_at: data.recordedAt,
        photo_url: data.photoUrl ?? null,
      })
      .select('*')
      .single();

    if (error) throw error;
    return mapMeasurement(row);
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
    meta?: { programTitle?: string; sessionTitle?: string; imageUrl?: string }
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
      })
      .select('*')
      .single();

    if (error) throw error;
    return mapCommunityPost({ ...data, user_name: 'Vous', likes: 0, comments_count: 0 });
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

  async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    const defaults: NotificationPreferences = {
      sessionReminders: true,
      weeklyRecap: true,
      communityUpdates: false,
      programUpdates: true,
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
      reminder_time: prefs.reminderTime,
    });
  },
};
