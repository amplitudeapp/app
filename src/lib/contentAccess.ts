import { FREE_SIGNATURE_VIDEO_ID } from '../constants/content';
import { Program, Video } from '../types';

export function canAccessProgram(program: Program, isPremium: boolean): boolean {
  if (isPremium) return true;
  return !program.isPremium;
}

export function isProgramLocked(program: Program, isPremium: boolean): boolean {
  return !canAccessProgram(program, isPremium);
}

export function canAccessVideo(video: Video, isPremium: boolean): boolean {
  if (isPremium) return true;
  return video.type === 'signature' && video.id === FREE_SIGNATURE_VIDEO_ID;
}

export function isVideoLocked(video: Video, isPremium: boolean): boolean {
  return !canAccessVideo(video, isPremium);
}
