import { getSupabase } from '../../lib/supabase';
import type { FunctionsHttpError } from '@supabase/supabase-js';

type ResetPasswordResult = { ok?: boolean; error?: string };

async function readFunctionErrorMessage(error: unknown, data: unknown): Promise<string | null> {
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

export async function resetPasswordWithOtp(
  email: string,
  token: string,
  password: string
): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase non configuré');

  const { data, error } = await sb.functions.invoke('reset-password-otp', {
    body: {
      email: email.trim().toLowerCase(),
      token: token.trim(),
      password,
    },
  });

  const fnError = await readFunctionErrorMessage(error, data);
  if (fnError) throw new Error(fnError);
  if (error) throw error;

  const result = (data as ResetPasswordResult) ?? {};
  if (result.error) throw new Error(result.error);
  if (!result.ok) throw new Error('Could not reset password');
}
