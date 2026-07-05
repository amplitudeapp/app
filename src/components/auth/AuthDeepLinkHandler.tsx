import { useEffect, useRef } from 'react';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import {
  handleSupabaseAuthDeepLink,
  isAuthRecoveryUrl,
  subscribeToAuthDeepLinks,
} from '../../lib/authDeepLink';

/** Traite les liens auth au démarrage (avant que les écrans enfants ne montent). */
export function AuthDeepLinkHandler() {
  const router = useRouter();
  const handledUrls = useRef(new Set<string>());

  useEffect(() => {
    const process = async (url: string | null) => {
      if (!url || !isAuthRecoveryUrl(url)) return;
      if (handledUrls.current.has(url)) return;
      handledUrls.current.add(url);

      try {
        const result = await handleSupabaseAuthDeepLink(url);
        if (result === 'recovery' || result === 'session') {
          router.replace('/reset-password');
        }
      } catch {
        router.replace('/reset-password');
      }
    };

    void Linking.getInitialURL().then(process);
    const unsubscribe = subscribeToAuthDeepLinks((url) => {
      void process(url);
    });

    return unsubscribe;
  }, [router]);

  return null;
}
