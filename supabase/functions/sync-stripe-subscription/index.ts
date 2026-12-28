// Sync subscription status from Stripe (restore purchases)
// Deploy: supabase functions deploy sync-stripe-subscription

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { getPublishableKey, getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';
import {
  activateCheckoutSession,
  getAllStripeClients,
  reconcileProfileSubscription,
  resolveStripeCustomerId,
  stripeCorsHeaders,
  type StripeClients,
  unprovenSubscriptionAlerter,
} from '../_shared/stripeSubscription.ts';
import { isPremiumProfile } from '../_shared/stripeUser.ts';
import { configuredAccounts, isResourceMissing, syncAccountFor } from '../_shared/stripeAccountGuard.ts';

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
  const encryptionKey = Deno.env.get('SETTINGS_ENCRYPTION_KEY');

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

  const userId = authData.user.id;
  const userEmail = authData.user.email ?? undefined;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  let sessionId: string | undefined;
  try {
    const body = await req.json();
    sessionId = typeof body?.session_id === 'string' ? body.session_id : undefined;
  } catch {
    sessionId = undefined;
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('subscription_status, subscription_expires_at, subscription_plan, stripe_account')
    .eq('id', userId)
    .maybeSingle();

  const profilePremium = profile ? isPremiumProfile(profile) : false;

  let clients: StripeClients;
  try {
    clients = await getAllStripeClients(supabase, encryptionKey);
  } catch (error) {
    console.error('[sync-stripe-subscription]', error);
    return new Response(JSON.stringify({ error: 'Stripe temporarily unavailable' }), {
      status: 503,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }
  const account = syncAccountFor(profile?.stripe_account, configuredAccounts(clients));
  const stripe = account ? clients[account] : undefined;
  if (!account || !stripe) {
    console.error('[sync-stripe-subscription] no Stripe client for account', profile?.stripe_account ?? 'fr');
    return new Response(JSON.stringify({ error: 'Stripe not configured' }), {
      status: 503,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    if (sessionId) {
      // A session created on the other Stripe account is unknown here: reconcile finds it.
      const direct = await activateCheckoutSession(
        supabase,
        stripe,
        userId,
        userEmail,
        sessionId,
        { encryptionKey, account, clients }
      ).catch((error) => {
        if (!isResourceMissing(error)) throw error;
        console.warn('[sync-stripe-subscription] checkout session not on', account, sessionId);
        return { active: false, status: 'none', plan: undefined };
      });
      if (direct.active) {
        return new Response(
          JSON.stringify({
            active: true,
            status: direct.status,
            plan: direct.plan,
          }),
          { headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    const customerId = await resolveStripeCustomerId(stripe, supabase, userId, userEmail);
    const reconciled = await reconcileProfileSubscription(
      supabase,
      clients,
      userId,
      customerId,
      userEmail,
      { alert: unprovenSubscriptionAlerter(supabase, encryptionKey) }
    );
    return new Response(JSON.stringify(reconciled), {
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[sync-stripe-subscription]', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
