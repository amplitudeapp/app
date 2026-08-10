import { DatabaseProfile, DatabaseMethod, DatabaseProgram, DatabaseVideo } from '../lib/supabase';
import { normalizeDurationSeconds } from './format';
import { parseVimeoFields } from './vimeo';
import {
  User,
  Method,
  Program,
  Video,
  VideoExercise,
  VIDEO_LEVELS,
  VideoLevel,
  WorkoutSetLog,
  SessionLog,
  ProgressMeasurement,
  CommunityPost,
  CommunityComment,
  ScheduledSession,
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
    subscriptionPlan: row.subscription_plan ?? undefined,
    currentProgramId: row.current_program_id ?? undefined,
    activeProgramIds:
      row.active_program_ids?.filter(Boolean) ??
      (row.current_program_id ? [row.current_program_id] : []),
    onboardingCompleted: row.onboarding_completed,
    shareStatsCommunity: row.share_stats_community ?? false,
    experienceLevel: row.experience_level ?? undefined,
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

function resolveMethod(
  methods: DatabaseMethod | DatabaseMethod[] | null | undefined
): DatabaseMethod | null {
  if (!methods) return null;
  return Array.isArray(methods) ? methods[0] ?? null : methods;
}

export function mapMethod(row: DatabaseMethod): Method {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle ?? '',
    goal: row.goal as Method['goal'],
    description: row.description ?? '',
    tracksProgress: row.tracks_progress === true,
    coverImageUrl: row.cover_image_url ?? '',
    tagline: row.tagline ?? '',
    sortOrder: row.sort_order ?? 0,
  };
}

export function methodToCardProgram(method: Method): Program {
  return {
    id: method.id,
    methodId: method.id,
    title: method.title,
    subtitle: method.subtitle,
    goal: method.goal,
    description: method.description,
    durationWeeks: 0,
    tracksProgress: method.tracksProgress,
    coverImageUrl: method.coverImageUrl,
    tagline: method.tagline,
    signatureSessionId: '',
    signatureSessionIds: [],
    complementarySessionIds: [],
    mobilitySessionIds: [],
    sessionSectionOrder: ['mobility', 'signature', 'complementary'],
    sortOrder: method.sortOrder,
  };
}

export function mapProgram(
  row: DatabaseProgram & { methods?: DatabaseMethod | DatabaseMethod[] | null }
): Program {
  const method = resolveMethod(row.methods);
  const compIds = row.complementary_session_ids ?? [];
  const signatureIds =
    row.signature_session_ids?.length
      ? row.signature_session_ids
      : row.signature_session_id
        ? [row.signature_session_id]
        : [];

  return {
    id: row.id,
    methodId: row.method_id ?? method?.id ?? '',
    title: row.title,
    subtitle: method?.subtitle ?? row.subtitle ?? '',
    goal: (method?.goal ?? row.goal ?? 'recovery') as Program['goal'],
    description: row.description ?? '',
    durationWeeks: row.duration_weeks,
    // Carried down from the section so every consumer of a Program knows
    // whether a global progression applies, without re-loading the method.
    tracksProgress: method?.tracks_progress === true,
    coverImageUrl: method?.cover_image_url ?? row.cover_image_url ?? '',
    tagline: method?.tagline ?? row.tagline ?? '',
    signatureSessionId: signatureIds[0] ?? '',
    signatureSessionIds: signatureIds,
    complementarySessionIds: compIds,
    mobilitySessionIds: row.mobility_session_ids ?? [],
    sessionSectionOrder: row.session_section_order ?? ['mobility', 'signature', 'complementary'],
    sortOrder: row.sort_order ?? 0,
  };
}

/** Ignores any value the database might hold outside the known levels. */
function parseVideoLevel(raw: string | null | undefined): VideoLevel | undefined {
  return raw && (VIDEO_LEVELS as readonly string[]).includes(raw)
    ? (raw as VideoLevel)
    : undefined;
}

/** Anything outside 1–52 weeks is treated as not filled in: better nothing than a wrong count. */
function parseRecommendedWeeks(raw: number | null | undefined): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  const weeks = Math.trunc(raw);
  return weeks >= 1 && weeks <= 52 ? weeks : undefined;
}

export function mapVideo(row: DatabaseVideo): Video {
  const vimeo = parseVimeoFields(row.vimeo_video_id, row.vimeo_hash);

  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    durationSeconds: normalizeDurationSeconds(row.duration_seconds),
    requiresEquipment: Boolean(row.requires_equipment),
    level: parseVideoLevel(row.level),
    recommendedWeeks: parseRecommendedWeeks(row.recommended_weeks),
    thumbnailUrl: row.thumbnail_url ?? '',
    vimeoVideoId: vimeo.videoId,
    vimeoHash: vimeo.hash ?? undefined,
    type: row.type,
    programId: row.program_id ?? '',
    weekNumber: row.week_number,
    orderInWeek: row.order_in_week,
    status: row.status,
    publishedAt: row.published_at ?? undefined,
    updatedAt: row.updated_at,
  };
}

function resolveLibraryExercise(
  exercises:
    | { vimeo_video_id: string | null; vimeo_hash: string | null; description: string | null }
    | { vimeo_video_id: string | null; vimeo_hash: string | null; description: string | null }[]
    | null
    | undefined
) {
  if (!exercises) return null;
  return Array.isArray(exercises) ? exercises[0] ?? null : exercises;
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
  exercises?:
    | { vimeo_video_id: string | null; vimeo_hash: string | null; description: string | null }
    | { vimeo_video_id: string | null; vimeo_hash: string | null; description: string | null }[]
    | null;
}): VideoExercise {
  const libraryExercise = resolveLibraryExercise(row.exercises);
  const libraryVimeo = libraryExercise?.vimeo_video_id
    ? parseVimeoFields(libraryExercise.vimeo_video_id, libraryExercise.vimeo_hash)
    : null;

  return {
    id: row.id,
    videoId: row.video_id,
    name: row.name,
    description: libraryExercise?.description?.trim() || undefined,
    muscleGroups: row.muscle_groups ?? undefined,
    sortOrder: row.sort_order,
    targetSets: row.target_sets,
    targetReps: row.target_reps,
    thumbnailUrl: row.thumbnail_url ?? undefined,
    vimeoVideoId: libraryVimeo?.videoId || undefined,
    vimeoHash: libraryVimeo?.hash ?? undefined,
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
  program_id: string | null;
  completed_at: string;
  duration_seconds: number;
  notes: string | null;
}): SessionLog {
  return {
    id: row.id,
    userId: row.user_id,
    videoId: row.video_id,
    programId: row.program_id ?? '',
    completedAt: row.completed_at,
    durationSeconds: row.duration_seconds,
    notes: row.notes ?? undefined,
  };
}

export function mapMeasurement(row: {
  id: string;
  user_id: string;
  method_id?: string | null;
  type: string;
  label: string;
  value: number;
  unit: string;
  recorded_at: string;
  photo_url: string | null;
  points?: unknown;
}): ProgressMeasurement {
  return {
    id: row.id,
    userId: row.user_id,
    methodId: row.method_id ?? undefined,
    type: row.type as ProgressMeasurement['type'],
    label: row.label,
    value: Number(row.value),
    unit: row.unit as ProgressMeasurement['unit'],
    recordedAt: row.recorded_at,
    photoUrl: row.photo_url ?? undefined,
    points: parseMeasurementPoints(row.points),
  };
}

/** Only accepts three well-formed 0–1 points; anything else is dropped. */
function parseMeasurementPoints(raw: unknown): ProgressMeasurement['points'] {
  if (!Array.isArray(raw) || raw.length !== 3) return undefined;

  const points = raw.map((point) => {
    if (typeof point !== 'object' || point === null) return null;
    const { x, y } = point as { x?: unknown; y?: unknown };
    if (typeof x !== 'number' || typeof y !== 'number') return null;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  });

  return points.every((point): point is { x: number; y: number } => point !== null)
    ? (points as ProgressMeasurement['points'])
    : undefined;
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

export function mapCommunityComment(row: {
  id: string;
  post_id: string;
  user_id: string;
  user_name?: string;
  user_avatar_url?: string;
  content: string;
  created_at: string;
}): CommunityComment {
  return {
    id: row.id,
    postId: row.post_id,
    userId: row.user_id,
    userName: row.user_name?.trim() || 'Utilisateur',
    userAvatarUrl: row.user_avatar_url ?? undefined,
    content: row.content,
    createdAt: row.created_at,
  };
}

export function mapScheduledSession(row: {
  id: string;
  user_id: string;
  video_id: string;
  program_id: string | null;
  scheduled_date: string;
  status: 'planned' | 'completed' | 'cancelled';
  created_at: string;
  video_title?: string;
  video_type?: Video['type'];
}): ScheduledSession {
  return {
    id: row.id,
    userId: row.user_id,
    videoId: row.video_id,
    programId: row.program_id ?? undefined,
    videoTitle: row.video_title ?? 'Séance',
    videoType: row.video_type ?? 'signature',
    scheduledDate: row.scheduled_date,
    status: row.status,
    createdAt: row.created_at,
  };
}
