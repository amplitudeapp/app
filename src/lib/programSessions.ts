import { Program, Video } from '../types';

export function getProgramSignatureVideos(program: Program, videos: Video[]): Video[] {
  const ids =
    program.signatureSessionIds.length > 0
      ? program.signatureSessionIds
      : program.signatureSessionId
        ? [program.signatureSessionId]
        : [];

  return ids
    .map((id) => videos.find((video) => video.id === id))
    .filter((video): video is Video => Boolean(video));
}

export function getProgramComplementaryVideos(program: Program, videos: Video[]): Video[] {
  const configured = program.complementarySessionIds.filter(Boolean);
  if (configured.length > 0) {
    return configured
      .map((id) => videos.find((video) => video.id === id))
      .filter((video): video is Video => Boolean(video));
  }

  return videos.filter((video) => video.type === 'complementary');
}

export function getProgramSessionVideos(program: Program, videos: Video[]): Video[] {
  return [...getProgramSignatureVideos(program, videos), ...getProgramComplementaryVideos(program, videos)];
}
