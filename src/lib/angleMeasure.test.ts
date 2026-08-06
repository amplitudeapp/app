import { describe, expect, it } from 'vitest';
import { ANGLE_PRESETS, angleAtVertex, getAnglePreset, getLocalizedAnglePreset } from './angleMeasure';
import { fr } from '../i18n/translations/fr';
import { en } from '../i18n/translations/en';

/**
 * angleAtVertex is generic maths and must stay untouched by AMELIO-2.
 * The property tests below guard the posture-specific reference points: the
 * fallback labels, the translations and the handle positions must stay in sync,
 * otherwise the handles open on body parts the labels do not name.
 */

function translateFrom(dict: Record<string, unknown>) {
  return (key: string): string =>
    key.split('.').reduce<unknown>((acc, part) => {
      if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
        return (acc as Record<string, unknown>)[part];
      }
      return undefined;
    }, dict) as string;
}

describe('angleAtVertex', () => {
  it('measures a right angle', () => {
    expect(angleAtVertex({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(90);
  });

  it('measures a straight angle', () => {
    expect(angleAtVertex({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(180);
  });

  it('returns 0 when a branch has no length', () => {
    expect(angleAtVertex({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(0);
  });
});

describe('getAnglePreset', () => {
  it('falls back to the split preset for an unknown key', () => {
    expect(getAnglePreset('unknown').measurementType).toBe('split');
  });
});

describe('posture reference points', () => {
  const presetKeys = Object.keys(ANGLE_PRESETS);

  it.each(presetKeys)('%s names three distinct body parts', (key) => {
    const labels = ANGLE_PRESETS[key].pointLabels;

    expect(new Set(labels).size).toBe(3);
  });

  it.each(presetKeys)('%s never falls back to a generic "Point X" label', (key) => {
    for (const label of ANGLE_PRESETS[key].pointLabels) {
      expect(label).not.toMatch(/^Point [ABC]$/);
    }
  });

  it.each(presetKeys)('%s keeps the fallback labels in sync with the French translation', (key) => {
    const t = translateFrom(fr as unknown as Record<string, unknown>);
    const localized = getLocalizedAnglePreset(key, t);

    expect(localized.pointLabels).toEqual(ANGLE_PRESETS[key].pointLabels);
  });

  it.each(presetKeys)('%s is fully translated in English too', (key) => {
    const t = translateFrom(en as unknown as Record<string, unknown>);
    const localized = getLocalizedAnglePreset(key, t);

    for (const label of localized.pointLabels) {
      expect(typeof label).toBe('string');
      expect(label.length).toBeGreaterThan(0);
    }
    expect(localized.guide.length).toBeGreaterThan(0);
  });

  it.each(presetKeys)('%s opens its vertex handle away from the two branches', (key) => {
    const [a, b, c] = ANGLE_PRESETS[key].defaultPoints;

    expect(b).not.toEqual(a);
    expect(b).not.toEqual(c);
    expect(angleAtVertex(a, b, c)).toBeGreaterThan(0);
  });
});
