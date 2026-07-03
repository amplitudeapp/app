import { Program, Video } from '../types';

export type SessionSectionType = 'signature' | 'mobility' | 'complementary';

export const FIXED_SESSION_SECTION_ORDER: SessionSectionType[] = [
  'mobility',
  'signature',
  'complementary',
];

function storedSignatureIds(program: Program): string[] {
  if (program.signatureSessionIds.length > 0) return program.signatureSessionIds;
  if (program.signatureSessionId) return [program.signatureSessionId];
  return [];
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids.filter(Boolean))];
}

function videosForIds(ids: string[], videos: Video[], type: Video['type']): Video[] {
  const byId = new Map(videos.map((video) => [video.id, video]));
  return ids
    .map((id) => byId.get(id))
    .filter((video): video is Video => Boolean(video && video.type === type));
}

/** Répartit les IDs enregistrés selon le type réel de la vidéo (corrige les données mal rangées). */
export function resolveProgramSessionIds(
  program: Program,
  videos: Video[]
): Record<SessionSectionType, string[]> {
  const signatureIds = uniqueIds(
    storedSignatureIds(program).filter(
      (id) => videos.find((video) => video.id === id)?.type === 'signature'
    )
  );

  const mobilityIds = uniqueIds([
    ...program.mobilitySessionIds,
    ...storedSignatureIds(program).filter(
      (id) => videos.find((video) => video.id === id)?.type === 'mobility'
    ),
  ]);

  const complementaryIds = uniqueIds(
    program.complementarySessionIds.filter(
      (id) => videos.find((video) => video.id === id)?.type === 'complementary'
    )
  );

  return {
    signature: signatureIds,
    mobility: mobilityIds,
    complementary: complementaryIds,
  };
}

export function getProgramSignatureVideos(program: Program, videos: Video[]): Video[] {
  return videosForIds(resolveProgramSessionIds(program, videos).signature, videos, 'signature');
}

export function getProgramMobilityVideos(program: Program, videos: Video[]): Video[] {
  return videosForIds(resolveProgramSessionIds(program, videos).mobility, videos, 'mobility');
}

export function getProgramComplementaryVideos(program: Program, videos: Video[]): Video[] {
  const { complementary: configuredIds } = resolveProgramSessionIds(program, videos);
  if (configuredIds.length > 0) {
    return videosForIds(configuredIds, videos, 'complementary');
  }

  return videos.filter((video) => video.type === 'complementary');
}

export type ProgramSessionSection = {
  type: SessionSectionType;
  videos: Video[];
};

export function getOrderedProgramSessionSections(
  program: Program,
  videos: Video[]
): ProgramSessionSection[] {
  const byType: Record<SessionSectionType, Video[]> = {
    mobility: getProgramMobilityVideos(program, videos),
    signature: getProgramSignatureVideos(program, videos),
    complementary: getProgramComplementaryVideos(program, videos),
  };

  const order = (program.sessionSectionOrder ?? FIXED_SESSION_SECTION_ORDER).filter(
    (type): type is SessionSectionType =>
      type === 'mobility' || type === 'signature' || type === 'complementary'
  );
  const sectionOrder = order.length > 0 ? order : FIXED_SESSION_SECTION_ORDER;

  return sectionOrder
    .map((type) => ({ type, videos: byType[type] }))
    .filter((section) => section.videos.length > 0);
}

export function getProgramSessionVideos(program: Program, videos: Video[]): Video[] {
  return getOrderedProgramSessionSections(program, videos).flatMap((section) => section.videos);
}
