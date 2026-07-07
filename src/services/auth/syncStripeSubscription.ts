import { getSupabase } from '../../lib/supabase';

export type StripeSyncResult = {
  active: boolean;
  status: string;
  plan?: string;
};

export async function syncStripeSubscription(
  sessionId?: string
): Promise<StripeSyncResult> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase non configuré');

  const { data, error } = await sb.functions.invoke('sync-stripe-subscription', {
    body: sessionId ? { session_id: sessionId } : {},
  });

  if (error) throw error;

  const result = (data as StripeSyncResult | null) ?? { active: false, status: 'none' };
  return result;
}
