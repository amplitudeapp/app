// Stripe Customer Portal — manage / cancel subscription
// Deploy: supabase functions deploy create-stripe-portal
// Stripe Dashboard → Paramètres → Portail client : activer la résiliation

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { getPublishableKey, getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';
import {
  getStripeClientFor,
  resolveStripeCustomerId,
  stripeCorsHeaders,
} from '../_shared/stripeSubscription.ts';
import { isResourceMissing, portalAccountFor } from '../_shared/stripeAccountGuard.ts';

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

  let returnUrl = 'https://www.amplitudeapp.fr';
  try {
    const body = await req.json();
    if (typeof body?.return_url === 'string' && body.return_url.startsWith('https://')) {
      returnUrl = body.return_url;
    }
  } catch {
    // pas de body / body invalide : on garde la valeur par défaut
  }

  const userId = authData.user.id;
  const userEmail = authData.user.email ?? undefined;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const { data: profile } = await supabase
    .from('profiles')
    .select('stripe_account')
    .eq('id', userId)
    .maybeSingle();
  const account = portalAccountFor(profile);

  const stripe = await getStripeClientFor(supabase, encryptionKey, account);
  if (!stripe) {
    return new Response(JSON.stringify({ error: 'Stripe not configured' }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const customerId = await resolveStripeCustomerId(stripe, supabase, userId, userEmail);
    if (!customerId) {
      return new Response(JSON.stringify({ error: 'No Stripe customer found' }), {
        status: 404,
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    if (isResourceMissing(error)) {
      console.warn('[create-stripe-portal] customer not found on', account, userId);
      return new Response(JSON.stringify({ error: 'No Stripe customer found' }), {
        status: 404,
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }
    console.error('[create-stripe-portal]', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
