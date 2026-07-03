import { VideoExercise, WorkoutSetLogInput } from '../types';

export type SetDraft = {
  setNumber: number;
  targetReps: number;
  reps: string;
  weightKg: string;
  completed: boolean;
};

export type ExerciseDraft = {
  exerciseId: string;
  name: string;
  description?: string;
  muscleGroups?: string;
  sets: SetDraft[];
};

export function buildExerciseDrafts(exercises: VideoExercise[]): ExerciseDraft[] {
  return exercises.map((exercise) => ({
    exerciseId: exercise.id,
    name: exercise.name,
    description: exercise.description,
    muscleGroups: exercise.muscleGroups,
    sets: Array.from({ length: exercise.targetSets }, (_, index) => ({
      setNumber: index + 1,
      targetReps: exercise.targetReps,
      reps: String(exercise.targetReps),
      weightKg: '',
      completed: false,
    })),
  }));
}

export function toggleSetCompleted(drafts: ExerciseDraft[], exerciseId: string, setNumber: number): ExerciseDraft[] {
  return drafts.map((exercise) => {
    if (exercise.exerciseId !== exerciseId) return exercise;
    return {
      ...exercise,
      sets: exercise.sets.map((set) =>
        set.setNumber === setNumber ? { ...set, completed: !set.completed } : set
      ),
    };
  });
}

export function updateSetField(
  drafts: ExerciseDraft[],
  exerciseId: string,
  setNumber: number,
  field: 'reps' | 'weightKg',
  value: string
): ExerciseDraft[] {
  return drafts.map((exercise) => {
    if (exercise.exerciseId !== exerciseId) return exercise;
    return {
      ...exercise,
      sets: exercise.sets.map((set) =>
        set.setNumber === setNumber ? { ...set, [field]: value } : set
      ),
    };
  });
}

export function countCompletedSets(drafts: ExerciseDraft[]): number {
  return drafts.reduce((total, exercise) => total + exercise.sets.filter((s) => s.completed).length, 0);
}

export function countTotalSets(drafts: ExerciseDraft[]): number {
  return drafts.reduce((total, exercise) => total + exercise.sets.length, 0);
}

export function findCurrentExerciseIndex(drafts: ExerciseDraft[]): number {
  const index = drafts.findIndex((exercise) => exercise.sets.some((set) => !set.completed));
  return index === -1 ? Math.max(0, drafts.length - 1) : index;
}

export function toWorkoutSetInputs(drafts: ExerciseDraft[]): WorkoutSetLogInput[] {
  const inputs: WorkoutSetLogInput[] = [];

  for (const exercise of drafts) {
    for (const set of exercise.sets) {
      const reps = parseInt(set.reps, 10);
      const weightKg = set.weightKg.trim() ? parseFloat(set.weightKg.replace(',', '.')) : undefined;

      if (!set.completed && !set.weightKg.trim()) continue;

      inputs.push({
        exerciseId: exercise.exerciseId,
        setNumber: set.setNumber,
        targetReps: set.targetReps,
        reps: Number.isFinite(reps) ? reps : set.targetReps,
        weightKg: Number.isFinite(weightKg) ? weightKg : undefined,
        completed: set.completed,
      });
    }
  }

  return inputs;
}
