import { getSupabase } from '../../lib/supabase';
import type { FunctionsHttpError, SupabaseClient } from '@supabase/supabase-js';

export type AuthEmailCheckStatus = 'not_found' | 'password_login' | 'password_setup';

const AUTH_EMAIL_CHECK_CACHE_MS = 60_000;
const authEmailCheckCache = new Map<string, { status: AuthEmailCheckStatus; at: number }>();

const RPC_MISSING_CODES = new Set(['42883', 'PGRST202']);

function parseAuthEmailStatus(value: unknown): AuthEmailCheckStatus | null {
  if (value === 'password_login' || value === 'password_setup' || value === 'not_found') {
    return value;
  }
  return null;
}

function readCachedAuthEmailStatus(email: string): AuthEmailCheckStatus | null {
  const hit = authEmailCheckCache.get(email);
  if (!hit) return null;
  if (Date.now() - hit.at > AUTH_EMAIL_CHECK_CACHE_MS) {
    authEmailCheckCache.delete(email);
    return null;
  }
  return hit.status;
}

function cacheAuthEmailStatus(email: string, status: AuthEmailCheckStatus): void {
  // Ne pas mettre en cache « not_found » : faux négatifs fréquents (race, typo corrigée).
  if (status === 'not_found') return;
  authEmailCheckCache.set(email, { status, at: Date.now() });
}

export function invalidateAuthEmailCheck(email: string): void {
  authEmailCheckCache.delete(email.trim().toLowerCase());
}

type SetupPasswordResult = { ok?: boolean; error?: string };

async function checkAuthEmailViaRpc(
  sb: SupabaseClient,
  email: string
): Promise<AuthEmailCheckStatus | null> {
  const { data, error } = await sb.rpc('check_auth_email_status', { p_email: email });
  if (error) {
    if (RPC_MISSING_CODES.has(error.code ?? '')) return null;
    throw error;
  }
  return parseAuthEmailStatus(data);
}

async function checkAuthEmailViaEdgeFunction(
  sb: SupabaseClient,
  email: string
): Promise<AuthEmailCheckStatus> {
  const { data, error } = await sb.functions.invoke('check-auth-email', {
    body: { email },
  });

  const fnError = await readFunctionErrorMessage(error, data);
  if (fnError) throw new Error(fnError);
  if (error) throw error;

  return parseAuthEmailStatus((data as { status?: AuthEmailCheckStatus })?.status) ?? 'not_found';
}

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

export async function checkAuthEmail(
  email: string,
  options?: { skipCache?: boolean }
): Promise<{ status: AuthEmailCheckStatus }> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase non configuré');

  const normalized = email.trim().toLowerCase();

  if (!options?.skipCache) {
    const cached = readCachedAuthEmailStatus(normalized);
    if (cached) return { status: cached };
  }

  let status: AuthEmailCheckStatus;
  const rpcStatus = await checkAuthEmailViaRpc(sb, normalized);

  if (rpcStatus != null) {
    status = rpcStatus;
    if (status === 'not_found') {
      const edgeStatus = await checkAuthEmailViaEdgeFunction(sb, normalized);
      if (edgeStatus !== 'not_found') status = edgeStatus;
    }
  } else {
    status = await checkAuthEmailViaEdgeFunction(sb, normalized);
  }

  cacheAuthEmailStatus(normalized, status);
  return { status };
}

async function setupInitialPasswordViaRpc(
  sb: SupabaseClient,
  email: string,
  password: string
): Promise<SetupPasswordResult | null> {
  const { data, error } = await sb.rpc('setup_initial_password', {
    p_email: email,
    p_password: password,
  });

  if (error) {
    if (RPC_MISSING_CODES.has(error.code ?? '')) return null;
    throw error;
  }

  return (data as SetupPasswordResult | null) ?? null;
}

async function setupInitialPasswordViaEdgeFunction(
  sb: SupabaseClient,
  email: string,
  password: string
): Promise<SetupPasswordResult> {
  const { data, error } = await sb.functions.invoke('setup-initial-password', {
    body: { email, password },
  });

  const fnError = await readFunctionErrorMessage(error, data);
  if (fnError) throw new Error(fnError);
  if (error) throw error;

  return (data as SetupPasswordResult) ?? {};
}

function assertSetupPasswordResult(payload: SetupPasswordResult | null): void {
  if (payload?.error) throw new Error(payload.error);
  if (!payload?.ok) throw new Error('Could not set password');
}

export async function setupInitialPassword(email: string, password: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase non configuré');

  const normalized = email.trim().toLowerCase();
  const rpcResult = await setupInitialPasswordViaRpc(sb, normalized, password);
  const result =
    rpcResult ?? (await setupInitialPasswordViaEdgeFunction(sb, normalized, password));

  assertSetupPasswordResult(result);
  invalidateAuthEmailCheck(normalized);
}
