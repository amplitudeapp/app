import { router, type Href } from 'expo-router';
import type { Program } from '../types';

/** Utilisé uniquement pour raccourcir la planification calendrier (1 programme par méthode). */
export function getDirectProgramId(programs: Program[]): string | undefined {
  return programs.length === 1 ? programs[0].id : undefined;
}

export function resolveMethodHref(methodId: string): Href {
  return `/method/${methodId}` as Href;
}

export function openMethod(methodId: string) {
  router.push(resolveMethodHref(methodId));
}
