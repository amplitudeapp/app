import { VideoExercise, WorkoutSetLog, WorkoutSetLogInput } from '../types';

export type SetDraft = {
  setNumber: number;
  targetReps: number;
  reps: string;
  weightKg: string;
  completed: boolean;
  /**
   * True while the values come from the previous session rather than from the
   * user. Such a set is never persisted until it is ticked or edited —
   * otherwise opening a session and walking away would log last week's weights
   * again, and the mistake would carry over session after session.
   */
  prefilled: boolean;
  /** What was actually done last time, shown as a reminder. */
  previous?: { reps: number | null; weightKg: number | null };
};

export type ExerciseDraft = {
  exerciseId: string;
  name: string;
  description?: string;
  muscleGroups?: string;
  sets: SetDraft[];
};

function indexPreviousSets(previousSets: WorkoutSetLog[]): Map<string, WorkoutSetLog> {
  const byKey = new Map<string, WorkoutSetLog>();
  for (const set of previousSets) {
    byKey.set(`${set.exerciseId}:${set.setNumber}`, set);
  }
  return byKey;
}

export function buildExerciseDrafts(
  exercises: VideoExercise[],
  previousSets: WorkoutSetLog[] = []
): ExerciseDraft[] {
  const previousByKey = indexPreviousSets(previousSets);

  return exercises.map((exercise) => ({
    exerciseId: exercise.id,
    name: exercise.name,
    description: exercise.description,
    muscleGroups: exercise.muscleGroups,
    sets: Array.from({ length: exercise.targetSets }, (_, index) => {
      const setNumber = index + 1;
      const previous = previousByKey.get(`${exercise.id}:${setNumber}`);
      const hasWeight = typeof previous?.weightKg === 'number' && Number.isFinite(previous.weightKg);

      return {
        setNumber,
        targetReps: exercise.targetReps,
        reps: previous?.reps != null ? String(previous.reps) : String(exercise.targetReps),
        weightKg: hasWeight ? String(previous!.weightKg) : '',
        completed: false,
        prefilled: Boolean(previous),
        ...(previous
          ? { previous: { reps: previous.reps ?? null, weightKg: previous.weightKg ?? null } }
          : {}),
      };
    }),
  }));
}

/** Short reminder of the previous session, e.g. "12 kg × 10" or "10 reps". */
export function formatPreviousSet(previous: SetDraft['previous']): string | null {
  if (!previous) return null;

  const hasWeight = typeof previous.weightKg === 'number' && Number.isFinite(previous.weightKg);
  const hasReps = typeof previous.reps === 'number' && Number.isFinite(previous.reps);

  if (hasWeight && hasReps) return `${previous.weightKg} kg × ${previous.reps}`;
  if (hasWeight) return `${previous.weightKg} kg`;
  if (hasReps) return `× ${previous.reps}`;
  return null;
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
        // Editing a field makes the value the user's own, so it counts.
        set.setNumber === setNumber ? { ...set, [field]: value, prefilled: false } : set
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

      // Skip anything the user did not confirm: an empty set, or one still
      // holding the previous session's values untouched.
      if (!set.completed && (set.prefilled || !set.weightKg.trim())) continue;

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
