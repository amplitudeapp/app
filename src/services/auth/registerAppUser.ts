import type { FunctionsHttpError, SupabaseClient } from '@supabase/supabase-js';
import { ACCOUNT_ALREADY_EXISTS } from '../../lib/authAccountExists';
import { AUTH_REQUEST_TIMEOUT_MS, withTimeout } from '../../lib/asyncTimeout';

// Shorter than the global auth timeout: if the Edge Function doesn't respond
// quickly (warm-up should have fired already), fall through to the signUp()
// fallback instead of blocking the user for 15 seconds.
const EDGE_REGISTER_TIMEOUT_MS = 7_000;

type RegisterPayload = {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
};

type RegisterEdgeResult = { ok?: boolean; error?: string; code?: string };

const EDGE_UNAVAILABLE_CODES = new Set(['404', '502', '503', '504']);

async function readFunctionErrorMessage(
  error: unknown,
  data: unknown
): Promise<string | null> {
  const payload = data as { error?: string } | null;
  if (payload?.error) return payload.error;

  if (error && typeof error === 'object' && 'context' in error) {
    try {
      const context = (error as FunctionsHttpError).context;
      if (context && typeof (context as Response).json === 'function') {
        const body = (await (context as Response).json()) as { error?: string };
        if (body?.error) return body.error;
      }
    } catch {
      // ignore parse errors
    }
  }

  return null;
}

function isEdgeFunctionUnavailable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { message?: string; status?: number; code?: string };
  if (candidate.status && EDGE_UNAVAILABLE_CODES.has(String(candidate.status))) return true;
  const message = candidate.message?.toLowerCase() ?? '';
  return (
    message.includes('failed to send a request to the edge function') ||
    message.includes('function not found') ||
    message.includes('404')
  );
}

export async function warmRegisterAppUser(sb: SupabaseClient): Promise<void> {
  try {
    await withTimeout(
      sb.functions.invoke('register-app-user', { body: { warm: true } }),
      8_000
    );
  } catch {
    // best effort
  }
}

export async function registerAppUserViaEdge(
  sb: SupabaseClient,
  data: RegisterPayload
): Promise<boolean> {
  const normalized = data.email.trim().toLowerCase();

  const { data: payload, error } = await withTimeout(
    sb.functions.invoke('register-app-user', {
      body: {
        email: normalized,
        password: data.password,
        first_name: data.firstName.trim(),
        last_name: data.lastName.trim(),
      },
    }),
    EDGE_REGISTER_TIMEOUT_MS
  );

  if (error) {
    if (isEdgeFunctionUnavailable(error)) return false;
    const fnError = await readFunctionErrorMessage(error, payload);
    if (fnError?.toLowerCase().includes('already')) {
      throw new Error(ACCOUNT_ALREADY_EXISTS);
    }
    throw error;
  }

  const result = (payload as RegisterEdgeResult | null) ?? {};
  if (result.code === 'already_exists' || result.error?.toLowerCase().includes('already')) {
    throw new Error(ACCOUNT_ALREADY_EXISTS);
  }
  if (result.error) throw new Error(result.error);
  return Boolean(result.ok);
}

export async function signInAfterRegister(
  sb: SupabaseClient,
  email: string,
  password: string
) {
  return withTimeout(
    sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password }),
    AUTH_REQUEST_TIMEOUT_MS
  );
}
