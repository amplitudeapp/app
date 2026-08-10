export type SessionType = 'signature' | 'complementary' | 'mobility';

export type ProgramGoal =
  | 'grand-ecart'
  | 'pancake'
  | 'backbend'
  | 'active-flexibility'
  | 'hip-mobility'
  | 'oversplit'
  | 'recovery'
  | 'lower-body';

export type ExperienceLevel = 'beginner' | 'intermediate' | 'expert';

export type SubscriptionBilling = 'monthly' | 'annual' | 'lifetime';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  experienceLevel?: ExperienceLevel;
  subscriptionStatus: 'trial' | 'active' | 'expired' | 'none';
  subscriptionExpiresAt?: string;
  subscriptionPlan?: string | null;
  subscriptionProductName?: string | null;
  subscriptionBilling?: SubscriptionBilling | null;
  currentProgramId?: string | null;
  activeProgramIds: string[];
  onboardingCompleted: boolean;
  shareStatsCommunity: boolean;
  createdAt: string;
}

export interface CommunityMemberProfile {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  shareStatsCommunity: boolean;
}

/** Ordre pédagogique, du plus accessible au plus avancé. */
export const VIDEO_LEVELS = [
  'grands-debutants',
  'debutants',
  'debutants-intermediaires',
  'debutants-confirmes',
  'intermediaires',
  'tous-niveaux',
] as const;

export type VideoLevel = (typeof VIDEO_LEVELS)[number];

export interface Video {
  id: string;
  title: string;
  description: string;
  durationSeconds: number;
  /** true = matériel requis (icône sur la carte) */
  requiresEquipment: boolean;
  /** Niveau pédagogique du cours — absent tant qu'il n'a pas été renseigné. */
  level?: VideoLevel;
  /**
   * Durée conseillée du cours, en semaines : c'est le « /4 » de « Semaine 2/4 ».
   * Absente tant qu'elle n'a pas été saisie — on n'affiche alors rien plutôt
   * qu'une progression inventée.
   */
  recommendedWeeks?: number;
  thumbnailUrl: string;
  /** ID Vimeo (ex. "76979871") — source gérée via le SaaS puis sync Supabase */
  vimeoVideoId: string;
  /** Hash optionnel pour vidéos non listées / privées (?h=…) */
  vimeoHash?: string;
  type: SessionType;
  programId: string;
  weekNumber: number;
  orderInWeek: number;
  status?: 'draft' | 'published' | 'archived';
  publishedAt?: string;
  updatedAt?: string;
}

export interface ScheduledSession {
  id: string;
  userId: string;
  videoId: string;
  programId?: string;
  videoTitle: string;
  videoType: SessionType;
  scheduledDate: string;
  status: 'planned' | 'completed' | 'cancelled';
  createdAt: string;
}

export interface Method {
  id: string;
  title: string;
  subtitle: string;
  goal: ProgramGoal;
  description: string;
  /** Voir Program.tracksProgress — c'est ici que la rubrique le déclare. */
  tracksProgress: boolean;
  coverImageUrl: string;
  tagline: string;
  sortOrder: number;
}

export interface Program {
  id: string;
  methodId: string;
  title: string;
  subtitle: string;
  goal: ProgramGoal;
  description: string;
  durationWeeks: number;
  /**
   * true only for a real structured program (« Programmes signatures »), which
   * runs week after week and can be finished. The other sections are course
   * libraries: members pick freely, so no global progression applies to them.
   * Inherited from the parent method at mapping time.
   */
  tracksProgress: boolean;
  coverImageUrl: string;
  tagline: string;
  signatureSessionId: string;
  signatureSessionIds: string[];
  complementarySessionIds: string[];
  mobilitySessionIds: string[];
  sessionSectionOrder: string[];
  sortOrder: number;
}

export interface WeekPlan {
  weekNumber: number;
  signatureSession: Video;
  complementarySessions: Video[];
  completedSessions: string[];
}

/** Exercice prescrit sur un training complémentaire (sync SaaS → Supabase) */
export interface VideoExercise {
  id: string;
  videoId: string;
  name: string;
  description?: string;
  muscleGroups?: string;
  sortOrder: number;
  targetSets: number;
  targetReps: number;
  thumbnailUrl?: string;
  /** Vidéo démo depuis la banque d'exercices */
  vimeoVideoId?: string;
  vimeoHash?: string;
}

/** Série réalisée par l'utilisatrice */
export interface WorkoutSetLog {
  id: string;
  sessionLogId: string;
  exerciseId: string;
  setNumber: number;
  targetReps?: number;
  reps?: number;
  weightKg?: number;
  completed: boolean;
}

export type WorkoutSetLogInput = Omit<WorkoutSetLog, 'id' | 'sessionLogId'>;

export interface SessionLog {
  id: string;
  userId: string;
  videoId: string;
  programId: string;
  completedAt: string;
  durationSeconds: number;
  notes?: string;
  workoutSets?: WorkoutSetLog[];
}

export interface ProgressMeasurement {
  id: string;
  userId: string;
  methodId?: string;
  type: 'split' | 'pancake' | 'backbend' | 'hip' | 'custom';
  label: string;
  value: number;
  unit: 'cm' | 'deg';
  recordedAt: string;
  photoUrl?: string;
  /**
   * Goniometer handles as normalised 0–1 coordinates [A, B (vertex), C].
   * Absent on measurements recorded before the feature existed — those are
   * shown without the angle overlay.
   */
  points?: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
}

export interface CommunityPost {
  id: string;
  userId: string;
  userName: string;
  userAvatarUrl?: string;
  content: string;
  imageUrl?: string;
  programTitle?: string;
  sessionTitle?: string;
  likes: number;
  commentsCount: number;
  createdAt: string;
  likedByMe?: boolean;
  userSharesStats?: boolean;
}

export interface CommunityComment {
  id: string;
  postId: string;
  userId: string;
  userName: string;
  userAvatarUrl?: string;
  content: string;
  createdAt: string;
}

export interface CalendarDay {
  date: string;
  sessions: SessionLog[];
  plannedSessions: Video[];
}

export interface NotificationPreferences {
  sessionReminders: boolean;
  weeklyRecap: boolean;
  communityUpdates: boolean;
  programUpdates: boolean;
  methodReminders: boolean;
  premiumPrompts: boolean;
  reminderTime: string;
}

export interface HealthSyncStatus {
  appleHealthConnected: boolean;
  googleFitConnected: boolean;
  lastSyncAt?: string;
}
