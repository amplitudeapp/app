import { VideoExercise } from '../types';

/** Fallback local si la migration 005 n’est pas encore appliquée */
export const FALLBACK_VIDEO_EXERCISES: Record<string, VideoExercise[]> = {
  'vid-ge-comp-1': [
    {
      id: 'ex-ge-comp-1-ischio',
      videoId: 'vid-ge-comp-1',
      name: 'Étirement ischio-jambiers actif',
      muscleGroups: 'Ischios, Adducteurs',
      sortOrder: 1,
      targetSets: 2,
      targetReps: 8,
    },
    {
      id: 'ex-ge-comp-1-fente',
      videoId: 'vid-ge-comp-1',
      name: 'Fente dynamique amplitude',
      muscleGroups: 'Quadriceps, Fessiers',
      sortOrder: 2,
      targetSets: 2,
      targetReps: 8,
    },
  ],
  'vid-ge-comp-2': [
    {
      id: 'ex-ge-comp-2-pont',
      videoId: 'vid-ge-comp-2',
      name: 'Pont fessier unilatéral',
      muscleGroups: 'Fessiers, Ischios',
      sortOrder: 1,
      targetSets: 3,
      targetReps: 10,
    },
    {
      id: 'ex-ge-comp-2-ouverture',
      videoId: 'vid-ge-comp-2',
      name: 'Ouverture hanches debout',
      muscleGroups: 'Adducteurs, Hanches',
      sortOrder: 2,
      targetSets: 2,
      targetReps: 8,
    },
  ],
};

export function getFallbackExercises(videoId: string): VideoExercise[] {
  return FALLBACK_VIDEO_EXERCISES[videoId] ?? [];
}
