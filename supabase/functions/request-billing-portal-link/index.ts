// Envoie un lien magique par email pour accéder au portail de facturation Stripe
// depuis la landing page, sans avoir besoin de se connecter à l'app.
// Deploy: supabase functions deploy request-billing-portal-link

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';
import { stripeCorsHeaders } from '../_shared/stripeSubscription.ts';
import { getResendConfig } from '../_shared/subscriptionNotify.ts';

const RESEND_API_URL = 'https://api.resend.com/emails';
const SITE_URL = 'https://www.amplitudeapp.fr';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: stripeCorsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = getSupabaseUrl();
  const serviceRoleKey = getSecretKey();
  const encryptionKey = Deno.env.get('SETTINGS_ENCRYPTION_KEY');

  if (!supabaseUrl || !serviceRoleKey || !encryptionKey) {
    return jsonResponse({ error: 'Server misconfigured' }, 500);
  }

  let email = '';
  try {
    const body = await req.json();
    email = String(body?.email ?? '').trim().toLowerCase();
  } catch {
    // ignore, validated below
  }

  if (!email || !EMAIL_PATTERN.test(email)) {
    return jsonResponse({ error: 'Invalid email' }, 400);
  }

  // Réponse volontairement générique dans tous les cas : on ne révèle jamais si
  // un email est lié (ou non) à un abonnement.
  const genericResponse = () => jsonResponse({ ok: true });

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const { data: profile } = await supabase
    .from('profiles')
    .select('stripe_customer_id')
    .eq('email', email)
    .maybeSingle();

  if (!profile?.stripe_customer_id) {
    return genericResponse();
  }

  const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
    type: 'magiclink',
    email,
    options: { redirectTo: `${SITE_URL}/billing-portal` },
  });

  const actionLink = linkData?.properties?.action_link;
  if (linkError || !actionLink) {
    console.error('[request-billing-portal-link] generateLink failed', linkError);
    return genericResponse();
  }

  const resendConfig = await getResendConfig(supabase, encryptionKey);
  if (!resendConfig) {
    console.error('[request-billing-portal-link] Resend not configured');
    return genericResponse();
  }

  const html = `
    <h2>Gérer votre abonnement Amplitude</h2>
    <p>Cliquez sur le lien ci-dessous pour accéder à la gestion de votre abonnement (modifier votre moyen de paiement, résilier, consulter vos factures).</p>
    <p><a href="${actionLink}">Gérer mon abonnement</a></p>
    <p>Ce lien est à usage unique et expire rapidement. Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet email.</p>
  `.trim();

  try {
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendConfig.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: resendConfig.from,
        to: [email],
        subject: 'Gérer votre abonnement Amplitude',
        html,
        reply_to: resendConfig.replyTo,
      }),
    });

    if (!response.ok) {
      console.error('[request-billing-portal-link] resend send failed', await response.text());
    }
  } catch (error) {
    console.error('[request-billing-portal-link] resend send error', error);
  }

  return genericResponse();
});
