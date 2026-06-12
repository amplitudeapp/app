import { DatabaseProfile, DatabaseProgram, DatabaseVideo } from '../lib/supabase';
import {
  User,
  Program,
  Video,
  VideoExercise,
  WorkoutSetLog,
  SessionLog,
  ProgressMeasurement,
  CommunityPost,
  CommunityMemberProfile,
} from '../types';

export function mapProfile(row: DatabaseProfile): User {
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    avatarUrl: row.avatar_url ?? undefined,
    subscriptionStatus: row.subscription_status,
    subscriptionExpiresAt: row.subscription_expires_at ?? undefined,
    currentProgramId: row.current_program_id ?? undefined,
    onboardingCompleted: row.onboarding_completed,
    shareStatsCommunity: row.share_stats_community ?? false,
    createdAt: row.created_at,
  };
}

export function mapCommunityMemberProfile(row: {
  id: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  share_stats_community: boolean;
}): CommunityMemberProfile {
  return {
    id: row.id,
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    avatarUrl: row.avatar_url ?? undefined,
    shareStatsCommunity: row.share_stats_community ?? false,
  };
}

export function mapProgram(row: DatabaseProgram): Program {
  const compIds = row.complementary_session_ids ?? [];
  const signatureIds =
    row.signature_session_ids?.length
      ? row.signature_session_ids
      : row.signature_session_id
        ? [row.signature_session_id]
        : [];

  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle ?? '',
    goal: row.goal as Program['goal'],
    description: row.description ?? '',
    durationWeeks: row.duration_weeks,
    coverImageUrl: row.cover_image_url ?? '',
    tagline: row.tagline ?? '',
    signatureSessionId: signatureIds[0] ?? '',
    signatureSessionIds: signatureIds,
    complementarySessionIds: compIds,
    isPremium: row.is_premium,
  };
}

export function mapVideo(row: DatabaseVideo): Video {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    durationSeconds: row.duration_seconds,
    thumbnailUrl: row.thumbnail_url ?? '',
    vimeoVideoId: row.vimeo_video_id,
    vimeoHash: row.vimeo_hash ?? undefined,
    type: row.type,
    programId: row.program_id,
    weekNumber: row.week_number,
    orderInWeek: row.order_in_week,
    status: row.status,
    publishedAt: row.published_at ?? undefined,
    updatedAt: row.updated_at,
  };
}

export function mapVideoExercise(row: {
  id: string;
  video_id: string;
  name: string;
  muscle_groups: string | null;
  sort_order: number;
  target_sets: number;
  target_reps: number;
  thumbnail_url: string | null;
}): VideoExercise {
  return {
    id: row.id,
    videoId: row.video_id,
    name: row.name,
    muscleGroups: row.muscle_groups ?? undefined,
    sortOrder: row.sort_order,
    targetSets: row.target_sets,
    targetReps: row.target_reps,
    thumbnailUrl: row.thumbnail_url ?? undefined,
  };
}

export function mapWorkoutSetLog(row: {
  id: string;
  session_log_id: string;
  exercise_id: string;
  set_number: number;
  target_reps: number | null;
  reps: number | null;
  weight_kg: number | null;
  completed: boolean;
}): WorkoutSetLog {
  return {
    id: row.id,
    sessionLogId: row.session_log_id,
    exerciseId: row.exercise_id,
    setNumber: row.set_number,
    targetReps: row.target_reps ?? undefined,
    reps: row.reps ?? undefined,
    weightKg: row.weight_kg != null ? Number(row.weight_kg) : undefined,
    completed: row.completed,
  };
}

export function mapSessionLog(row: {
  id: string;
  user_id: string;
  video_id: string;
  program_id: string;
  completed_at: string;
  duration_seconds: number;
  notes: string | null;
}): SessionLog {
  return {
    id: row.id,
    userId: row.user_id,
    videoId: row.video_id,
    programId: row.program_id,
    completedAt: row.completed_at,
    durationSeconds: row.duration_seconds,
    notes: row.notes ?? undefined,
  };
}

export function mapMeasurement(row: {
  id: string;
  user_id: string;
  type: string;
  label: string;
  value: number;
  unit: string;
  recorded_at: string;
  photo_url: string | null;
}): ProgressMeasurement {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type as ProgressMeasurement['type'],
    label: row.label,
    value: Number(row.value),
    unit: row.unit as ProgressMeasurement['unit'],
    recordedAt: row.recorded_at,
    photoUrl: row.photo_url ?? undefined,
  };
}

export function mapCommunityPost(row: {
  id: string;
  user_id: string;
  user_name?: string;
  user_avatar_url?: string;
  content: string;
  image_url?: string | null;
  program_title?: string | null;
  session_title?: string | null;
  likes?: number;
  comments_count?: number;
  created_at: string;
  liked_by_me?: boolean;
  share_stats_community?: boolean;
}): CommunityPost {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name?.trim() || 'Utilisateur',
    userAvatarUrl: row.user_avatar_url ?? undefined,
    userSharesStats: row.share_stats_community ?? false,
    content: row.content,
    imageUrl: row.image_url ?? undefined,
    programTitle: row.program_title ?? undefined,
    sessionTitle: row.session_title ?? undefined,
    likes: row.likes ?? 0,
    commentsCount: row.comments_count ?? 0,
    createdAt: row.created_at,
    likedByMe: row.liked_by_me ?? false,
  };
}
