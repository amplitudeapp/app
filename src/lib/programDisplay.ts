import { VIDEO_LEVELS, VideoLevel } from '../types';

/** Libellé badge carte / détail programme (partie avant le tiret du sous-titre). */
export function getProgramSubtitleLabel(subtitle: string): string {
  return subtitle.split('—')[0].trim();
}

export function getMethodLevelFilters(
  methods: { subtitle: string }[],
  allLabel: string
): { key: string; label: string }[] {
  const labels = [
    ...new Set(
      methods
        .map((method) => getProgramSubtitleLabel(method.subtitle))
        .filter(Boolean)
    ),
  ].sort((a, b) => a.localeCompare(b, 'fr'));

  return [{ key: 'all', label: allLabel }, ...labels.map((label) => ({ key: label, label }))];
}

export type EquipmentFilter = 'all' | 'with' | 'without';

/** Filtre catalogue « avec / sans matériel » (propriété de la vidéo). */
export function filterVideosByEquipment<T extends { requiresEquipment: boolean }>(
  videos: T[],
  filter: EquipmentFilter
): T[] {
  if (filter === 'all') return videos;
  return videos.filter((video) =>
    filter === 'with' ? video.requiresEquipment : !video.requiresEquipment
  );
}

export type VideoLevelFilter = VideoLevel | 'all';

/**
 * Only the levels actually used by the catalogue, kept in teaching order —
 * sorting them alphabetically would bury « Grands débutants » in the middle.
 */
export function getVideoLevelFilters<T extends { level?: VideoLevel }>(
  videos: T[],
  allLabel: string,
  labelFor: (level: VideoLevel) => string = (level) => level
): { key: VideoLevelFilter; label: string }[] {
  const used = new Set(videos.map((video) => video.level).filter(Boolean));

  return [
    { key: 'all' as const, label: allLabel },
    ...VIDEO_LEVELS.filter((level) => used.has(level)).map((level) => ({
      key: level,
      label: labelFor(level),
    })),
  ];
}

export function filterVideosByLevel<T extends { level?: VideoLevel }>(
  videos: T[],
  filter: VideoLevelFilter
): T[] {
  if (filter === 'all') return videos;
  return videos.filter((video) => video.level === filter);
}

export function filterMethodsByLevel<T extends { subtitle: string }>(
  methods: T[],
  filterKey: string
): T[] {
  if (filterKey === 'all') return methods;
  return methods.filter(
    (method) => getProgramSubtitleLabel(method.subtitle) === filterKey
  );
}
