// Supabase Edge Function — Stripe Checkout Session
// Deploy: supabase functions deploy create-stripe-checkout
// Secrets custom requis : SETTINGS_ENCRYPTION_KEY
// (STRIPE_WEBHOOK_SECRET pour stripe-webhook uniquement)
// SUPABASE_URL / clés API : injectés automatiquement par Supabase

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import Stripe from 'https://esm.sh/stripe@17.7.0?target=deno';
import { getPublishableKey, getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';
import { decryptSetting } from '../_shared/settingsCrypto.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = getSupabaseUrl();
  const supabaseAnonKey = getPublishableKey();
  const serviceRoleKey = getSecretKey();
  const encryptionKey = Deno.env.get('SETTINGS_ENCRYPTION_KEY')?.trim() ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !encryptionKey) {
    return new Response(JSON.stringify({ error: 'Missing environment variables' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: authData, error: authError } = await supabaseUser.auth.getUser();
  if (authError || !authData.user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const userId = authData.user.id;
  const userEmail = authData.user.email ?? undefined;

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const { data: setting } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'stripe_secret_key')
    .maybeSingle();

  if (!setting?.value) {
    return new Response(JSON.stringify({ error: 'Stripe not configured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { data: product } = await supabase
    .from('stripe_products')
    .select('stripe_monthly_price_id, name')
    .eq('active', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  const { data: priceSetting } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'stripe_monthly_price_id')
    .maybeSingle();

  const priceId =
    product?.stripe_monthly_price_id ??
    priceSetting?.value ??
    Deno.env.get('STRIPE_MONTHLY_PRICE_ID') ??
    null;

  if (!priceId) {
    return new Response(
      JSON.stringify({
        error:
          'No active Stripe price configured. Add a row in stripe_products or app_settings (stripe_monthly_price_id).',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const stripeSecret = await decryptSetting(setting.value, encryptionKey);
  const stripe = new Stripe(stripeSecret, { apiVersion: '2025-02-24.acacia' });

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer_email: userEmail,
    receipt_email: userEmail,
    client_reference_id: userId,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: 'amplitude://payment-success?session_id={CHECKOUT_SESSION_ID}',
    cancel_url: 'amplitude://payment-cancel',
    metadata: { supabase_user_id: userId },
    subscription_data: {
      metadata: { supabase_user_id: userId },
    },
    allow_promotion_codes: true,
  });

  return new Response(JSON.stringify({ url: session.url }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
