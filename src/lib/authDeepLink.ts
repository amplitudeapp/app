import * as Linking from 'expo-linking';
import { getSupabase } from './supabase';

export const PASSWORD_RESET_REDIRECT = 'amplitude://reset-password';

type ParsedAuthParams = {
  access_token: string | null;
  refresh_token: string | null;
  code: string | null;
  token_hash: string | null;
  type: string | null;
  error: string | null;
  error_description: string | null;
};

function mergeParams(target: Record<string, string>, source: string) {
  if (!source) return;
  const params = new URLSearchParams(source);
  params.forEach((value, key) => {
    target[key] = value;
  });
}

export function parseSupabaseAuthUrl(url: string): ParsedAuthParams {
  const params: Record<string, string> = {};

  const hashIndex = url.indexOf('#');
  if (hashIndex >= 0) {
    mergeParams(params, url.slice(hashIndex + 1));
  }

  const queryIndex = url.indexOf('?');
  if (queryIndex >= 0) {
    const query = url.slice(queryIndex + 1, hashIndex >= 0 ? hashIndex : undefined);
    mergeParams(params, query);
  }

  try {
    const parsed = Linking.parse(url);
    if (parsed.queryParams) {
      for (const [key, value] of Object.entries(parsed.queryParams)) {
        if (typeof value === 'string') {
          params[key] = value;
        }
      }
    }
  } catch {
    // ignore
  }

  return {
    access_token: params.access_token ?? null,
    refresh_token: params.refresh_token ?? null,
    code: params.code ?? null,
    token_hash: params.token_hash ?? null,
    type: params.type ?? null,
    error: params.error ?? null,
    error_description: params.error_description ?? null,
  };
}

export async function handleSupabaseAuthDeepLink(
  url: string
): Promise<'recovery' | 'session' | 'none'> {
  const sb = getSupabase();
  if (!sb || !url) return 'none';

  const { access_token, refresh_token, code, token_hash, type, error, error_description } =
    parseSupabaseAuthUrl(url);

  if (error) {
    throw new Error(error_description ?? error);
  }

  // Pattern recommandé : le token_hash n'est consommé que par cet appel explicite,
  // jamais par un simple GET — insensible aux prefetch des clients mail.
  if (token_hash) {
    const otpType = type === 'magiclink' || type === 'email' ? 'email' : 'recovery';
    const { error: otpError } = await sb.auth.verifyOtp({ type: otpType, token_hash });
    if (otpError) throw otpError;
    return type === 'recovery' ? 'recovery' : 'session';
  }

  if (code) {
    const { error: exchangeError } = await sb.auth.exchangeCodeForSession(code);
    if (exchangeError) throw exchangeError;
    return type === 'recovery' ? 'recovery' : 'session';
  }

  if (!access_token || !refresh_token) return 'none';

  const { error: sessionError } = await sb.auth.setSession({ access_token, refresh_token });
  if (sessionError) throw sessionError;

  return type === 'recovery' ? 'recovery' : 'session';
}

export function subscribeToAuthDeepLinks(
  onUrl: (url: string) => void
): () => void {
  const subscription = Linking.addEventListener('url', ({ url }) => {
    if (url) onUrl(url);
  });
  return () => subscription.remove();
}
