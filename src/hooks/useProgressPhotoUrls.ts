import { useEffect, useState } from 'react';
import type { ProgressMeasurement } from '../types';
import { resolveProgressPhotoUrls } from '../lib/progressPhotoUpload';

export function useProgressPhotoUrls(measurements: ProgressMeasurement[]) {
  const [urls, setUrls] = useState<Map<string, string>>(new Map());
  const photoKey = measurements
    .filter((m) => m.photoUrl)
    .map((m) => `${m.id}:${m.photoUrl}`)
    .join('|');

  useEffect(() => {
    let cancelled = false;
    const withPhotos = measurements.filter((m) => m.photoUrl);

    if (withPhotos.length === 0) {
      setUrls(new Map());
      return;
    }

    resolveProgressPhotoUrls(withPhotos).then((map) => {
      if (!cancelled) setUrls(map);
    });

    return () => {
      cancelled = true;
    };
  }, [photoKey]);

  return urls;
}
