import { describe, expect, it } from 'vitest';
import {
  filterMethodsByLevel,
  filterVideosByEquipment,
  filterVideosByLevel,
  getMethodLevelFilters,
  getProgramSubtitleLabel,
  getVideoLevelFilters,
} from './programDisplay';

/**
 * Transition tests — the level filters are currently derived from the free-text
 * method subtitle. AMELIO-4 replaces this with a real level column, so these
 * lock the behaviour that must keep working during the migration.
 */

describe('getProgramSubtitleLabel', () => {
  it('keeps only the part before the em dash', () => {
    expect(getProgramSubtitleLabel('Débutants — 4 semaines')).toBe('Débutants');
  });

  it('returns the whole subtitle when there is no dash', () => {
    expect(getProgramSubtitleLabel('Tous niveaux')).toBe('Tous niveaux');
  });

  it('trims surrounding whitespace', () => {
    expect(getProgramSubtitleLabel('  Intermédiaires  ')).toBe('Intermédiaires');
  });
});

describe('getMethodLevelFilters', () => {
  it('always exposes the "all" entry first', () => {
    const filters = getMethodLevelFilters([{ subtitle: 'Débutants' }], 'Tous');

    expect(filters[0]).toEqual({ key: 'all', label: 'Tous' });
  });

  it('deduplicates levels shared by several methods', () => {
    const filters = getMethodLevelFilters(
      [{ subtitle: 'Débutants' }, { subtitle: 'Débutants — 4 semaines' }],
      'Tous'
    );

    expect(filters).toHaveLength(2);
    expect(filters[1].key).toBe('Débutants');
  });

  it('skips methods without a subtitle', () => {
    const filters = getMethodLevelFilters([{ subtitle: '' }, { subtitle: 'Débutants' }], 'Tous');

    expect(filters.map((f) => f.key)).toEqual(['all', 'Débutants']);
  });
});

describe('filterVideosByEquipment (AMELIO-3)', () => {
  const videos = [
    { id: 'a', requiresEquipment: true },
    { id: 'b', requiresEquipment: false },
    { id: 'c', requiresEquipment: false },
  ];

  it('returns everything by default', () => {
    expect(filterVideosByEquipment(videos, 'all')).toHaveLength(3);
  });

  it('keeps only the courses needing equipment', () => {
    expect(filterVideosByEquipment(videos, 'with').map((v) => v.id)).toEqual(['a']);
  });

  it('keeps only the courses needing nothing', () => {
    expect(filterVideosByEquipment(videos, 'without').map((v) => v.id)).toEqual(['b', 'c']);
  });

  it('does not mutate the source list', () => {
    filterVideosByEquipment(videos, 'with');

    expect(videos).toHaveLength(3);
  });
});

describe('video levels (AMELIO-4)', () => {
  const videos = [
    { id: 'a', level: 'tous-niveaux' as const },
    { id: 'b', level: 'grands-debutants' as const },
    { id: 'c', level: 'debutants' as const },
    { id: 'd', level: undefined },
    { id: 'e', level: 'grands-debutants' as const },
  ];

  it('lists the levels actually used, in teaching order rather than alphabetical', () => {
    const keys = getVideoLevelFilters(videos, 'Tous').map((f) => f.key);

    expect(keys).toEqual(['all', 'grands-debutants', 'debutants', 'tous-niveaux']);
  });

  it('puts "grands débutants" first, before "débutants"', () => {
    const keys = getVideoLevelFilters(videos, 'Tous').map((f) => f.key);

    expect(keys.indexOf('grands-debutants')).toBeLessThan(keys.indexOf('debutants'));
  });

  it('offers no level filter when none is set', () => {
    expect(getVideoLevelFilters([{ id: 'x', level: undefined }], 'Tous')).toHaveLength(1);
  });

  it('keeps only the courses of the chosen level', () => {
    expect(filterVideosByLevel(videos, 'grands-debutants').map((v) => v.id)).toEqual(['b', 'e']);
  });

  it('returns everything for the "all" key, including courses without a level', () => {
    expect(filterVideosByLevel(videos, 'all')).toHaveLength(5);
  });
});

describe('filterMethodsByLevel', () => {
  const methods = [
    { id: 'a', subtitle: 'Débutants — 4 semaines' },
    { id: 'b', subtitle: 'Intermédiaires' },
  ];

  it('returns everything for the "all" key', () => {
    expect(filterMethodsByLevel(methods, 'all')).toHaveLength(2);
  });

  it('matches on the label, not the raw subtitle', () => {
    expect(filterMethodsByLevel(methods, 'Débutants').map((m) => m.id)).toEqual(['a']);
  });

  it('returns nothing for an unknown level', () => {
    expect(filterMethodsByLevel(methods, 'Experts')).toEqual([]);
  });
});
