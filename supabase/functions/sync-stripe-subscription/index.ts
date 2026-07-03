// Sync subscription status from Stripe (restore purchases)
// Deploy: supabase functions deploy sync-stripe-subscription

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { getPublishableKey, getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';
import {
  activateCheckoutSession,
  findLifetimeCheckoutSession,
  findPremiumSubscription,
  getStripeClient,
  resolveStripeCustomerId,
  stripeCorsHeaders,
  syncLifetimePurchaseProfile,
  syncSubscriptionProfile,
} from '../_shared/stripeSubscription.ts';
import { isPremiumProfile } from '../_shared/stripeUser.ts';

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
    .select('subscription_status, subscription_expires_at, subscription_plan')
    .eq('id', userId)
    .maybeSingle();

  const profilePremium = profile ? isPremiumProfile(profile) : false;

  const stripe = await getStripeClient(supabase, encryptionKey);
  if (!stripe) {
    return new Response(JSON.stringify({ error: 'Stripe not configured' }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    if (sessionId) {
      const direct = await activateCheckoutSession(
        supabase,
        stripe,
        userId,
        userEmail,
        sessionId,
        { encryptionKey }
      );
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
    if (!customerId) {
      return new Response(
        JSON.stringify({
          active: profilePremium,
          status: profile?.subscription_status ?? 'none',
        }),
        { headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const subscription = await findPremiumSubscription(stripe, customerId);
    if (subscription) {
      await syncSubscriptionProfile(supabase, stripe, userId, subscription.id, customerId);
      const status = subscription.status === 'trialing' ? 'trial' : 'active';
      return new Response(JSON.stringify({ active: true, status }), {
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const lifetimeSession = await findLifetimeCheckoutSession(stripe, customerId);
    if (lifetimeSession) {
      await syncLifetimePurchaseProfile(supabase, stripe, userId, customerId, lifetimeSession);
      return new Response(JSON.stringify({ active: true, status: 'active', plan: 'lifetime' }), {
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Ne jamais effacer un abonnement actif : le webhook peut être en retard.
    if (profilePremium) {
      return new Response(
        JSON.stringify({
          active: true,
          status: profile.subscription_status ?? 'active',
        }),
        { headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        active: false,
        status: profile?.subscription_status ?? 'none',
      }),
      { headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('[sync-stripe-subscription]', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
