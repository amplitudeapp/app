import { describe, expect, it } from 'vitest';
import {
  buildExerciseDrafts,
  countCompletedSets,
  toggleSetCompleted,
  toWorkoutSetInputs,
  updateSetField,
} from './workoutLog';
import type { VideoExercise } from '../types';

/**
 * Transition tests — these lock the behaviour that the "prefill previous
 * weights" feature (AMELIO-5) must not break. The critical one is that an
 * untouched set is never persisted: prefilling values must not turn a skipped
 * session into a logged one.
 */

function makeExercise(overrides: Partial<VideoExercise> = {}): VideoExercise {
  return {
    id: 'ex-1',
    videoId: 'v1',
    name: 'Squat',
    muscleGroups: 'jambes',
    sortOrder: 1,
    targetSets: 3,
    targetReps: 8,
    ...overrides,
  } as VideoExercise;
}

describe('buildExerciseDrafts', () => {
  it('creates exactly targetSets rows, reps prefilled and weight empty', () => {
    const [draft] = buildExerciseDrafts([makeExercise({ targetSets: 3, targetReps: 8 })]);

    expect(draft.sets).toHaveLength(3);
    expect(draft.sets.map((s) => s.setNumber)).toEqual([1, 2, 3]);
    expect(draft.sets.every((s) => s.reps === '8')).toBe(true);
    expect(draft.sets.every((s) => s.weightKg === '')).toBe(true);
    expect(draft.sets.every((s) => s.completed === false)).toBe(true);
  });
});

describe('toWorkoutSetInputs', () => {
  it('persists nothing when the user never touched the session', () => {
    const drafts = buildExerciseDrafts([makeExercise()]);

    expect(toWorkoutSetInputs(drafts)).toEqual([]);
  });

  it('persists a set once it is marked as completed', () => {
    let drafts = buildExerciseDrafts([makeExercise()]);
    drafts = toggleSetCompleted(drafts, 'ex-1', 1);

    const inputs = toWorkoutSetInputs(drafts);

    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toMatchObject({ exerciseId: 'ex-1', setNumber: 1, completed: true });
  });

  it('persists a set once a weight has been entered, even if not completed', () => {
    let drafts = buildExerciseDrafts([makeExercise()]);
    drafts = updateSetField(drafts, 'ex-1', 2, 'weightKg', '12');

    const inputs = toWorkoutSetInputs(drafts);

    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toMatchObject({ setNumber: 2, weightKg: 12, completed: false });
  });

  it('accepts a comma as decimal separator', () => {
    let drafts = buildExerciseDrafts([makeExercise({ targetSets: 1 })]);
    drafts = updateSetField(drafts, 'ex-1', 1, 'weightKg', '12,5');

    expect(toWorkoutSetInputs(drafts)[0].weightKg).toBe(12.5);
  });

  it('falls back to targetReps when the reps field is not a number', () => {
    let drafts = buildExerciseDrafts([makeExercise({ targetSets: 1, targetReps: 8 })]);
    drafts = updateSetField(drafts, 'ex-1', 1, 'reps', '');
    drafts = toggleSetCompleted(drafts, 'ex-1', 1);

    expect(toWorkoutSetInputs(drafts)[0].reps).toBe(8);
  });

  it('omits the weight when the field is left empty', () => {
    let drafts = buildExerciseDrafts([makeExercise({ targetSets: 1 })]);
    drafts = toggleSetCompleted(drafts, 'ex-1', 1);

    expect(toWorkoutSetInputs(drafts)[0].weightKg).toBeUndefined();
  });
});

describe('draft helpers', () => {
  it('toggles a single set without touching the others', () => {
    let drafts = buildExerciseDrafts([makeExercise({ targetSets: 3 })]);
    drafts = toggleSetCompleted(drafts, 'ex-1', 2);

    expect(drafts[0].sets.map((s) => s.completed)).toEqual([false, true, false]);
    expect(countCompletedSets(drafts)).toBe(1);
  });

  it('leaves other exercises untouched when updating a field', () => {
    let drafts = buildExerciseDrafts([
      makeExercise({ id: 'ex-1', targetSets: 1 }),
      makeExercise({ id: 'ex-2', targetSets: 1 }),
    ]);
    drafts = updateSetField(drafts, 'ex-1', 1, 'weightKg', '20');

    expect(drafts[0].sets[0].weightKg).toBe('20');
    expect(drafts[1].sets[0].weightKg).toBe('');
  });
});
