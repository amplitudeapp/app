import type { ProgressMeasurement } from '../types';

export type Point2 = { x: number; y: number };

/** Angle en degrés au sommet B (A–B–C) */
export function angleAtVertex(a: Point2, b: Point2, c: Point2): number {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const magBa = Math.hypot(bax, bay);
  const magBc = Math.hypot(bcx, bcy);
  if (magBa === 0 || magBc === 0) return 0;
  const cos = Math.max(-1, Math.min(1, (bax * bcx + bay * bcy) / (magBa * magBc)));
  return Math.round((Math.acos(cos) * 180) / Math.PI);
}

export type AnglePreset = {
  measurementType: ProgressMeasurement['type'];
  label: string;
  /** A, B (sommet), C */
  pointLabels: [string, string, string];
  guide: string;
  defaultPoints: [Point2, Point2, Point2];
};

/**
 * Reference points are posture-specific: B is always the vertex the angle is
 * measured at. Labels here are the fallback used when a translation key is
 * missing — the displayed ones come from i18n (getLocalizedAnglePreset).
 * defaultPoints are the starting positions of the three handles, so they must
 * match the body parts named in pointLabels.
 */
export const ANGLE_PRESETS: Record<string, AnglePreset> = {
  split: {
    measurementType: 'split',
    label: 'Grand écart',
    pointLabels: ['Cheville gauche', 'Bassin', 'Cheville droite'],
    guide:
      'Photo de profil, corps entier visible. Placez le bassin (sommet), puis la cheville gauche et la cheville droite.',
    defaultPoints: [
      { x: 0.28, y: 0.72 },
      { x: 0.5, y: 0.45 },
      { x: 0.72, y: 0.78 },
    ],
  },
  pancake: {
    measurementType: 'pancake',
    label: 'Pancake',
    pointLabels: ['Cheville gauche', 'Tête', 'Cheville droite'],
    guide:
      'Photo de face, jambes écartées. Placez la tête (sommet), puis chaque cheville.',
    defaultPoints: [
      { x: 0.22, y: 0.78 },
      { x: 0.5, y: 0.58 },
      { x: 0.78, y: 0.78 },
    ],
  },
  backbend: {
    measurementType: 'backbend',
    label: 'Backbend',
    pointLabels: ['Mains', 'Bassin', 'Pieds'],
    guide: 'Photo de profil en pont. Placez le bassin (sommet), puis les mains et les pieds.',
    defaultPoints: [
      { x: 0.25, y: 0.8 },
      { x: 0.5, y: 0.35 },
      { x: 0.75, y: 0.8 },
    ],
  },
  hip: {
    measurementType: 'hip',
    label: 'Ouverture de hanches',
    pointLabels: ['Cheville gauche', 'Bassin', 'Cheville droite'],
    guide: 'Photo de face. Placez le bassin (sommet), puis chaque cheville.',
    defaultPoints: [
      { x: 0.28, y: 0.72 },
      { x: 0.5, y: 0.45 },
      { x: 0.72, y: 0.78 },
    ],
  },
};

export function getAnglePreset(key: string): AnglePreset {
  return ANGLE_PRESETS[key] ?? ANGLE_PRESETS.split;
}

export function formatAngle(value: number): string {
  return `${value.toFixed(1)}°`;
}

export type ProgressExercise = {
  presetKey: keyof typeof ANGLE_PRESETS;
  type: ProgressMeasurement['type'];
  label: string;
  icon: 'resize-outline' | 'remove-outline' | 'infinite-outline' | 'body-outline';
};

/** Exercices mesurables par photo (goniomètre) */
export const PROGRESS_EXERCISES: ProgressExercise[] = [
  { presetKey: 'split', type: 'split', label: 'Grand écart', icon: 'resize-outline' },
  { presetKey: 'pancake', type: 'pancake', label: 'Pancake', icon: 'remove-outline' },
  { presetKey: 'backbend', type: 'backbend', label: 'Backbend', icon: 'infinite-outline' },
  { presetKey: 'hip', type: 'hip', label: 'Ouverture de hanches', icon: 'body-outline' },
];

export function getExerciseByType(type: ProgressMeasurement['type']): ProgressExercise | undefined {
  return PROGRESS_EXERCISES.find((e) => e.type === type);
}

type TranslateFn = (key: string, vars?: Record<string, string | number>) => string;

export function getLocalizedAnglePreset(key: string, t: TranslateFn): AnglePreset {
  const presetKey = key in ANGLE_PRESETS ? key : 'split';
  const base = ANGLE_PRESETS[presetKey as keyof typeof ANGLE_PRESETS];
  return {
    ...base,
    label: t(`exercises.${presetKey}.label`),
    pointLabels: [
      t(`exercises.${presetKey}.pointA`),
      t(`exercises.${presetKey}.pointB`),
      t(`exercises.${presetKey}.pointC`),
    ] as [string, string, string],
    guide: t(`exercises.${presetKey}.guide`),
  };
}

export function getPresetKeyForMethodGoal(goal: string): keyof typeof ANGLE_PRESETS {
  switch (goal) {
    case 'pancake':
      return 'pancake';
    case 'backbend':
      return 'backbend';
    case 'hip-mobility':
      return 'hip';
    case 'grand-ecart':
    case 'oversplit':
    default:
      return 'split';
  }
}

export function getLocalizedProgressExercises(t: TranslateFn): ProgressExercise[] {
  return PROGRESS_EXERCISES.map((exercise) => ({
    ...exercise,
    label: t(`exercises.${exercise.presetKey}.label`),
  }));
}
