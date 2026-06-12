import { VideoExercise, WorkoutSetLog } from '../types';

export type ExerciseSetGroup = {
  exerciseId: string;
  name: string;
  muscleGroups?: string;
  sets: WorkoutSetLog[];
};

export function groupWorkoutSets(
  sets: WorkoutSetLog[],
  exercises: VideoExercise[]
): ExerciseSetGroup[] {
  const exerciseMap = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const groups = new Map<string, ExerciseSetGroup>();

  for (const set of sets) {
    const exercise = exerciseMap.get(set.exerciseId);
    const existing = groups.get(set.exerciseId);

    if (existing) {
      existing.sets.push(set);
      continue;
    }

    groups.set(set.exerciseId, {
      exerciseId: set.exerciseId,
      name: exercise?.name ?? 'Exercice',
      muscleGroups: exercise?.muscleGroups,
      sets: [set],
    });
  }

  return [...groups.values()].map((group) => ({
    ...group,
    sets: group.sets.sort((a, b) => a.setNumber - b.setNumber),
  }));
}

export function formatWorkoutSummary(sets: WorkoutSetLog[]): string | undefined {
  if (sets.length === 0) return undefined;

  const exerciseCount = new Set(sets.map((set) => set.exerciseId)).size;
  const completedSets = sets.filter((set) => set.completed).length;

  if (completedSets === 0) {
    return `${exerciseCount} exercice${exerciseCount > 1 ? 's' : ''}`;
  }

  return `${exerciseCount} exercice${exerciseCount > 1 ? 's' : ''} · ${completedSets} série${completedSets > 1 ? 's' : ''}`;
}
