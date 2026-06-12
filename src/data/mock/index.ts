import { Program, Video, CommunityPost, ProgressMeasurement } from '../../types';
import { PREMIUM_PLAN } from '../../constants/subscription';
import { DEMO_VIMEO_IDS } from '../../lib/vimeo';

export const PROGRAMS: Program[] = [
  {
    id: 'prog-grand-ecart',
    title: 'Grand Écart',
    subtitle: 'Méthode signature — 4 semaines',
    goal: 'grand-ecart',
    description:
      'Une progression structurée vers le grand écart frontal. Cours guidé premium + trainings complémentaires silencieux. 3 séances max par semaine.',
    durationWeeks: 4,
    coverImageUrl: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=800&q=80',
    tagline: 'La répétition crée la progression.',
    signatureSessionId: 'vid-ge-signature',
    signatureSessionIds: ['vid-ge-signature'],
    complementarySessionIds: ['vid-ge-comp-1', 'vid-ge-comp-2'],
    isPremium: true,
  },
  {
    id: 'prog-pancake',
    title: 'Pancake',
    subtitle: 'Méthode signature — 4 semaines',
    goal: 'pancake',
    description:
      'Développez votre pancake avec une approche fitness : contrôle musculaire, amplitude progressive, répétitions intelligentes.',
    durationWeeks: 4,
    coverImageUrl: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=800&q=80',
    tagline: 'Moins d\'entraînement. Plus de résultats.',
    signatureSessionId: 'vid-pancake-signature',
    signatureSessionIds: ['vid-pancake-signature'],
    complementarySessionIds: ['vid-pancake-comp-1', 'vid-pancake-comp-2'],
    isPremium: true,
  },
  {
    id: 'prog-backbend',
    title: 'Backbend',
    subtitle: 'Méthode signature — 4 semaines',
    goal: 'backbend',
    description:
      'Maîtrisez les backbends avec précision : placements, respiration, progression nerveuse. Pas de volume inutile.',
    durationWeeks: 4,
    coverImageUrl: 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=800&q=80',
    tagline: 'La qualité du mouvement avant la quantité.',
    signatureSessionId: 'vid-backbend-signature',
    signatureSessionIds: ['vid-backbend-signature'],
    complementarySessionIds: ['vid-backbend-comp-1', 'vid-backbend-comp-2'],
    isPremium: true,
  },
  {
    id: 'prog-hip-mobility',
    title: 'Mobilité Hanches',
    subtitle: 'Méthode signature — 4 semaines',
    goal: 'hip-mobility',
    description:
      'Libérez vos hanches pour le squat, le deadlift et la vie quotidienne. Méthode cohérente, résultats durables.',
    durationWeeks: 4,
    coverImageUrl: 'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=800&q=80',
    tagline: 'Souplesse compatible avec une vie normale.',
    signatureSessionId: 'vid-hip-signature',
    signatureSessionIds: ['vid-hip-signature'],
    complementarySessionIds: ['vid-hip-comp-1', 'vid-hip-comp-2'],
    isPremium: true,
  },
  {
    id: 'prog-active-flex',
    title: 'Souplesse Active',
    subtitle: 'Méthode signature — 4 semaines',
    goal: 'active-flexibility',
    description:
      'Développez une souplesse utilisable en mouvement. Force + amplitude = performance durable.',
    durationWeeks: 4,
    coverImageUrl: 'https://images.unsplash.com/photo-1599901860904-17e06e708245?w=800&q=80',
    tagline: 'Une approche fitness de la souplesse.',
    signatureSessionId: 'vid-active-signature',
    signatureSessionIds: ['vid-active-signature'],
    complementarySessionIds: ['vid-active-comp-1', 'vid-active-comp-2'],
    isPremium: true,
  },
  {
    id: 'prog-recovery',
    title: 'Recovery Mobilité',
    subtitle: 'Méthode signature — 4 semaines',
    goal: 'recovery',
    description:
      'Récupération active et mobilité fonctionnelle. Idéal entre vos cycles de musculation.',
    durationWeeks: 4,
    coverImageUrl: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=800&q=80',
    tagline: 'Performance durable.',
    signatureSessionId: 'vid-recovery-signature',
    signatureSessionIds: ['vid-recovery-signature'],
    complementarySessionIds: ['vid-recovery-comp-1', 'vid-recovery-comp-2'],
    isPremium: false,
  },
];

export const VIDEOS: Video[] = [
  {
    id: 'vid-ge-signature',
    title: 'Cours Signature — Grand Écart',
    description: 'Séance guidée premium. Coaching précis, respiration, placements et alignement.',
    durationSeconds: 1500,
    thumbnailUrl: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=600&q=80',
    vimeoVideoId: DEMO_VIMEO_IDS.signature,
    type: 'signature',
    programId: 'prog-grand-ecart',
    weekNumber: 1,
    orderInWeek: 1,
  },
  {
    id: 'vid-ge-comp-1',
    title: 'Training A — Ischios & Adducteurs',
    description: 'Entraînement silencieux. Timer, séries, répétitions. Musique.',
    durationSeconds: 900,
    thumbnailUrl: 'https://images.unsplash.com/photo-1574680096145-d05b474e2155?w=600&q=80',
    vimeoVideoId: DEMO_VIMEO_IDS.complementaryA,
    type: 'complementary',
    programId: 'prog-grand-ecart',
    weekNumber: 1,
    orderInWeek: 2,
  },
  {
    id: 'vid-ge-comp-2',
    title: 'Training B — Amplitude Active',
    description: 'Renforcement actif pour approfondir le travail du cours principal.',
    durationSeconds: 720,
    thumbnailUrl: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=600&q=80',
    vimeoVideoId: DEMO_VIMEO_IDS.complementaryB,
    type: 'complementary',
    programId: 'prog-grand-ecart',
    weekNumber: 1,
    orderInWeek: 3,
  },
  {
    id: 'vid-pancake-signature',
    title: 'Cours Signature — Pancake',
    description: '25 minutes de coaching immersif pour poser les fondations du pancake.',
    durationSeconds: 1500,
    thumbnailUrl: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=600&q=80',
    vimeoVideoId: DEMO_VIMEO_IDS.signature,
    type: 'signature',
    programId: 'prog-pancake',
    weekNumber: 1,
    orderInWeek: 1,
  },
  {
    id: 'vid-pancake-comp-1',
    title: 'Training A — Hanches & Ischios',
    description: '10 minutes. Format fitness silencieux.',
    durationSeconds: 600,
    thumbnailUrl: 'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=600&q=80',
    vimeoVideoId: DEMO_VIMEO_IDS.complementaryA,
    type: 'complementary',
    programId: 'prog-pancake',
    weekNumber: 1,
    orderInWeek: 2,
  },
  {
    id: 'vid-pancake-comp-2',
    title: 'Training B — Contrôle & Amplitude',
    description: '15 minutes de travail ciblé.',
    durationSeconds: 900,
    thumbnailUrl: 'https://images.unsplash.com/photo-1599901860904-17e06e708245?w=600&q=80',
    vimeoVideoId: DEMO_VIMEO_IDS.complementaryB,
    type: 'complementary',
    programId: 'prog-pancake',
    weekNumber: 1,
    orderInWeek: 3,
  },
];

export const COMMUNITY_POSTS: CommunityPost[] = [
  {
    id: 'post-1',
    userId: 'user-2',
    userName: 'Marie L.',
    content: 'Semaine 3 du Grand Écart — je vois enfin une vraie progression. La méthode fonctionne.',
    programTitle: 'Grand Écart',
    sessionTitle: 'Cours Signature',
    likes: 24,
    commentsCount: 5,
    createdAt: '2026-06-03T18:30:00Z',
    likedByMe: false,
  },
  {
    id: 'post-2',
    userId: 'user-3',
    userName: 'Thomas K.',
    content: '3 séances par semaine, c\'est largement suffisant. Fin de séance : -2 cm sur mon écart frontal.',
    imageUrl: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=600&q=80',
    programTitle: 'Grand Écart',
    likes: 41,
    commentsCount: 12,
    createdAt: '2026-06-02T09:15:00Z',
    likedByMe: true,
  },
  {
    id: 'post-3',
    userId: 'user-4',
    userName: 'Sophie R.',
    content: 'Le training silencieux du Pancake est incroyable. Format fitness appliqué à la souplesse, exactement ce qu\'il me fallait.',
    programTitle: 'Pancake',
    sessionTitle: 'Training A',
    likes: 18,
    commentsCount: 3,
    createdAt: '2026-06-01T20:00:00Z',
    likedByMe: false,
  },
];

export const PROGRESS_MEASUREMENTS: ProgressMeasurement[] = [
  {
    id: 'meas-1',
    userId: 'user-1',
    type: 'split',
    label: 'Écart frontal',
    value: 12,
    unit: 'cm',
    recordedAt: '2026-05-01T10:00:00Z',
  },
  {
    id: 'meas-2',
    userId: 'user-1',
    type: 'split',
    label: 'Écart frontal',
    value: 8,
    unit: 'cm',
    recordedAt: '2026-05-15T10:00:00Z',
  },
  {
    id: 'meas-3',
    userId: 'user-1',
    type: 'split',
    label: 'Écart frontal',
    value: 4,
    unit: 'cm',
    recordedAt: '2026-06-01T10:00:00Z',
  },
];

export const SUBSCRIPTION_PLANS = [PREMIUM_PLAN];

export function getProgramById(id: string): Program | undefined {
  return PROGRAMS.find((p) => p.id === id);
}

export function getVideosByProgram(programId: string): Video[] {
  return VIDEOS.filter((v) => v.programId === programId);
}

export function getVideoById(id: string): Video | undefined {
  return VIDEOS.find((v) => v.id === id);
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  return `${mins} min`;
}
