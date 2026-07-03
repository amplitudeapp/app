// Confirm Stripe Checkout after redirect — activates Premium without waiting for webhook
// Deploy: supabase functions deploy confirm-stripe-checkout

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import {
  activateCheckoutSession,
  getStripeClient,
  stripeCorsHeaders,
} from '../_shared/stripeSubscription.ts';
import { getPublishableKey, getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: stripeCorsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = getSupabaseUrl();
  const supabaseAnonKey = getPublishableKey();
  const serviceRoleKey = getSecretKey();
  const encryptionKey = Deno.env.get('SETTINGS_ENCRYPTION_KEY')?.trim() ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !encryptionKey) {
    return new Response(JSON.stringify({ error: 'Missing environment variables' }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: authData, error: authError } = await supabaseUser.auth.getUser();
  if (authError || !authData.user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let sessionId: string | undefined;
  try {
    const body = await req.json();
    sessionId = typeof body?.session_id === 'string' ? body.session_id : undefined;
  } catch {
    sessionId = undefined;
  }

  if (!sessionId) {
    return new Response(JSON.stringify({ error: 'session_id required' }), {
      status: 400,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const stripe = await getStripeClient(supabase, encryptionKey);

  if (!stripe) {
    return new Response(JSON.stringify({ error: 'Stripe not configured' }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const result = await activateCheckoutSession(
      supabase,
      stripe,
      authData.user.id,
      authData.user.email,
      sessionId,
      { notifyAdmin: true, encryptionKey }
    );

    if (result.error) {
      const status = result.error === 'Session does not belong to user' ? 403 : 400;
      return new Response(JSON.stringify({ error: result.error, active: false }), {
        status,
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        active: result.active,
        status: result.status,
        plan: result.plan,
      }),
      { headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('[confirm-stripe-checkout]', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
