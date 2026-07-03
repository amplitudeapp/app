import { getSupabase } from '../../lib/supabase';
import type { FunctionsHttpError } from '@supabase/supabase-js';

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
      // ignore
    }
  }

  return null;
}

export async function deleteAccount(): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase non configuré');

  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error('Not authenticated');

  const { data, error } = await sb.functions.invoke('delete-account', { method: 'POST' });

  const fnError = await readFunctionErrorMessage(error, data);
  if (fnError) throw new Error(fnError);
  if (error) throw error;

  const payload = data as { ok?: boolean; error?: string };
  if (payload?.error) throw new Error(payload.error);
  if (!payload?.ok) throw new Error('Delete failed');

  await sb.auth.signOut();
}
