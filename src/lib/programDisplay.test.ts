import { describe, expect, it } from 'vitest';
import {
  filterMethodsByLevel,
  filterVideosByEquipment,
  filterVideosByLevel,
  getMethodLevelFilters,
  getProgramSubtitleLabel,
  getVideoLevelFilters,
  getMethodIdsByLevel,
  groupVideosByMethod,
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

/**
 * Filtering by level used to drop members straight into a flat list of courses,
 * losing the method description that carries the entry instructions ("AVEC
 * MATÉRIEL : blocs de yoga & élastique…", how long to repeat each course).
 * Grouping keeps that context attached to the courses it applies to.
 */
describe('groupVideosByMethod', () => {
  const methods = [
    { id: 'm-hip', title: 'Mobilité de hanches', sortOrder: 2 },
    { id: 'm-soft', title: 'Stretching doux', sortOrder: 1 },
  ] as Parameters<typeof groupVideosByMethod>[2];

  const programs = [
    { id: 'p-hip', methodId: 'm-hip' },
    { id: 'p-soft', methodId: 'm-soft' },
  ];

  const videos = [
    { id: 'v1', programId: 'p-hip' },
    { id: 'v2', programId: 'p-soft' },
    { id: 'v3', programId: 'p-hip' },
  ];

  it('groups each course under the method of its program', () => {
    const groups = groupVideosByMethod(videos, programs, methods);

    expect(groups.map((g) => g.method.id)).toEqual(['m-soft', 'm-hip']);
    expect(groups[1].videos.map((v) => v.id)).toEqual(['v1', 'v3']);
  });

  it('follows the method sort order, not the order of the courses', () => {
    expect(groupVideosByMethod(videos, programs, methods)[0].method.title).toBe('Stretching doux');
  });

  it('leaves out a method whose courses were all filtered away', () => {
    const groups = groupVideosByMethod([{ id: 'v2', programId: 'p-soft' }], programs, methods);

    expect(groups).toHaveLength(1);
    expect(groups[0].method.id).toBe('m-soft');
  });

  it('ignores a course whose program is unknown rather than crashing', () => {
    const groups = groupVideosByMethod(
      [{ id: 'v9', programId: 'p-deleted' }, { id: 'v2', programId: 'p-soft' }],
      programs,
      methods
    );

    expect(groups).toHaveLength(1);
    expect(groups[0].videos.map((v) => v.id)).toEqual(['v2']);
  });

  it('returns nothing when there is no course at all', () => {
    expect(groupVideosByMethod([], programs, methods)).toEqual([]);
  });
});

/**
 * The Methods tab used to build its level filter from each section's subtitle —
 * free text like "Débutants / intermédiaires". A section whose courses include
 * a "Grands débutants" one therefore never appeared under that filter, and the
 * level simply could not be picked: no subtitle carried it.
 *
 * Levels belong to courses, so the filter is derived from courses.
 */
describe('getMethodIdsByLevel', () => {
  const methods = [
    { id: 'm-hip', title: 'Mobilité de hanches', sortOrder: 1 },
    { id: 'm-soft', title: 'Stretching doux', sortOrder: 2 },
  ] as Parameters<typeof groupVideosByMethod>[2];

  const programs = [
    { id: 'p-hip', methodId: 'm-hip' },
    { id: 'p-soft', methodId: 'm-soft' },
  ];

  const videos = [
    { id: 'v1', programId: 'p-hip', level: 'grands-debutants' as const },
    { id: 'v2', programId: 'p-hip', level: 'debutants-confirmes' as const },
    { id: 'v3', programId: 'p-soft', level: 'tous-niveaux' as const },
    { id: 'v4', programId: 'p-soft', level: undefined },
  ];

  it('lists a section under every level its courses carry', () => {
    const byLevel = getMethodIdsByLevel(videos, programs, methods);

    expect([...(byLevel.get('grands-debutants') ?? [])]).toEqual(['m-hip']);
    expect([...(byLevel.get('debutants-confirmes') ?? [])]).toEqual(['m-hip']);
    expect([...(byLevel.get('tous-niveaux') ?? [])]).toEqual(['m-soft']);
  });

  it('surfaces « Grands débutants » even though no subtitle mentions it', () => {
    const byLevel = getMethodIdsByLevel(videos, programs, methods);

    expect(byLevel.has('grands-debutants')).toBe(true);
  });

  it('ignores courses with no level', () => {
    const byLevel = getMethodIdsByLevel(videos, programs, methods);
    const all = [...byLevel.values()].flatMap((set) => [...set]);

    expect(all.filter((id) => id === 'm-soft')).toHaveLength(1);
  });

  it('ignores a course whose program is unknown', () => {
    const byLevel = getMethodIdsByLevel(
      [{ id: 'v9', programId: 'p-deleted', level: 'debutants' as const }],
      programs,
      methods
    );

    expect(byLevel.size).toBe(0);
  });
});
