import * as Linking from 'expo-linking';
import { getSupabase } from './supabase';

export const PASSWORD_RESET_REDIRECT = 'amplitude://reset-password';
export const PASSWORD_RESET_WEB_REDIRECT = 'https://www.amplitudeapp.fr/reset-password';

type ParsedAuthParams = {
  access_token: string | null;
  refresh_token: string | null;
  code: string | null;
  token_hash: string | null;
  type: string | null;
  error: string | null;
  error_description: string | null;
};

type AuthDeepLinkResult = 'recovery' | 'session' | 'none';

let exchangeInFlight: Promise<AuthDeepLinkResult> | null = null;
let lastHandledUrl: string | null = null;

function isRecoveryType(type: string | null): boolean {
  return type === 'recovery';
}

function isExpiredAuthError(error: unknown): boolean {
  const message = (error as { message?: string })?.message?.toLowerCase() ?? '';
  return (
    message.includes('expired') ||
    message.includes('invalid') ||
    message.includes('already been used') ||
    message.includes('code verifier')
  );
}

async function hasActiveSession(): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  const { data: { session } } = await sb.auth.getSession();
  return Boolean(session);
}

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

export function isAuthRecoveryUrl(url: string): boolean {
  if (!url) return false;
  if (url.includes('reset-password')) return true;

  const { type, token_hash, code, access_token, refresh_token } = parseSupabaseAuthUrl(url);
  if (type === 'recovery') return true;
  if (token_hash && type === 'recovery') return true;
  if (code && type === 'recovery') return true;
  if (access_token && refresh_token && type === 'recovery') return true;

  return false;
}

export async function handleSupabaseAuthDeepLink(
  url: string
): Promise<AuthDeepLinkResult> {
  if (!url) return 'none';

  if (lastHandledUrl === url) {
    if (await hasActiveSession()) {
      const { type } = parseSupabaseAuthUrl(url);
      return isRecoveryType(type) ? 'recovery' : 'session';
    }
  }

  if (exchangeInFlight) {
    return exchangeInFlight;
  }

  exchangeInFlight = handleSupabaseAuthDeepLinkInternal(url).finally(() => {
    exchangeInFlight = null;
  });

  return exchangeInFlight;
}

async function handleSupabaseAuthDeepLinkInternal(
  url: string
): Promise<AuthDeepLinkResult> {
  const sb = getSupabase();
  if (!sb) return 'none';

  const { access_token, refresh_token, code, token_hash, type, error, error_description } =
    parseSupabaseAuthUrl(url);

  if (error) {
    throw new Error(error_description ?? error);
  }

  // Préféré sur mobile : lien direct token_hash (template email Supabase).
  if (token_hash) {
    const otpType = type === 'magiclink' || type === 'email' ? 'email' : 'recovery';
    const { error: otpError } = await sb.auth.verifyOtp({ type: otpType, token_hash });
    if (otpError) {
      if (isExpiredAuthError(otpError) && (await hasActiveSession())) {
        lastHandledUrl = url;
        return isRecoveryType(type) ? 'recovery' : 'session';
      }
      throw otpError;
    }
    lastHandledUrl = url;
    return isRecoveryType(type) ? 'recovery' : 'session';
  }

  if (code) {
    const { error: exchangeError } = await sb.auth.exchangeCodeForSession(code);
    if (exchangeError) {
      if (isExpiredAuthError(exchangeError) && (await hasActiveSession())) {
        lastHandledUrl = url;
        return isRecoveryType(type) ? 'recovery' : 'session';
      }
      throw exchangeError;
    }
    lastHandledUrl = url;
    return isRecoveryType(type) ? 'recovery' : 'session';
  }

  if (!access_token || !refresh_token) return 'none';

  const { error: sessionError } = await sb.auth.setSession({ access_token, refresh_token });
  if (sessionError) {
    if (isExpiredAuthError(sessionError) && (await hasActiveSession())) {
      lastHandledUrl = url;
      return isRecoveryType(type) ? 'recovery' : 'session';
    }
    throw sessionError;
  }

  lastHandledUrl = url;
  return isRecoveryType(type) ? 'recovery' : 'session';
}

export function subscribeToAuthDeepLinks(
  onUrl: (url: string) => void
): () => void {
  const subscription = Linking.addEventListener('url', ({ url }) => {
    if (url) onUrl(url);
  });
  return () => subscription.remove();
}
