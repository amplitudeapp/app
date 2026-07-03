import { router, type Href } from 'expo-router';

type OpenSessionOptions = {
  scheduledId?: string;
  /** Écran de retour au fermeture du cours (évite de remonter toute la pile). */
  returnTo?: Href;
};

export function openSession(videoId: string, options?: OpenSessionOptions) {
  const returnTo = String(options?.returnTo ?? '/(tabs)');
  router.push({
    pathname: '/session/[id]',
    params: {
      id: videoId,
      scheduledId: options?.scheduledId,
      returnTo,
    },
  });
}

export function exitSession(returnTo?: string) {
  if (router.canGoBack()) {
    router.back();
    return;
  }

  const target = (returnTo as Href | undefined) ?? '/(tabs)';
  try {
    router.dismissTo(target);
  } catch {
    router.replace(target);
  }
}
