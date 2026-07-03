import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { decryptSetting } from './settingsCrypto.ts';

const RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_NOTIFY_EMAIL = 'contact@amplitudeapp.fr';
const DEFAULT_NOTIFY_FROM_EMAIL = 'notifications@amplitudeapp.fr';
const NOTIFY_LOG_KEY = 'subscription_notify_last_log';
const EMAIL_LIST_SPLIT = /[,;\n]\s*/;

function parseEmailList(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  return [
    ...new Set(
      raw
        .split(EMAIL_LIST_SPLIT)
        .map((email) => email.trim().toLowerCase())
        .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    ),
  ];
}

async function resolveNotifyRecipients(supabase: SupabaseClient): Promise<string[]> {
  const { data } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'subscription_notify_email')
    .maybeSingle();

  const recipients = [
    ...parseEmailList(data?.value),
    ...parseEmailList(Deno.env.get('SUBSCRIPTION_NOTIFY_EMAIL')),
  ];

  if (recipients.length > 0) return [...new Set(recipients)];
  return [DEFAULT_NOTIFY_EMAIL];
}

async function persistNotifyLog(
  supabase: SupabaseClient,
  log: {
    at: string;
    ok: boolean;
    recipients: string[];
    error?: string | null;
    resendId?: string | null;
    source: 'webhook';
  }
) {
  const { error } = await supabase.from('app_settings').upsert(
    {
      key: NOTIFY_LOG_KEY,
      value: JSON.stringify(log),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  if (error) {
    console.error('[subscription-notify] failed to persist log:', error.message);
  }
}

export async function getResendConfig(
  supabase: SupabaseClient,
  encryptionKey: string
): Promise<{ apiKey: string; from: string; replyTo: string } | null> {
  const envApiKey = Deno.env.get('RESEND_API_KEY')?.trim();
  const fromEmail = Deno.env.get('SUBSCRIPTION_NOTIFY_FROM_EMAIL')?.trim() ?? DEFAULT_NOTIFY_FROM_EMAIL;
  const envFromName = Deno.env.get('NEWSLETTER_FROM_NAME')?.trim();

  if (envApiKey) {
    const from = envFromName ? `${envFromName} <${fromEmail}>` : fromEmail;
    return { apiKey: envApiKey, from, replyTo: DEFAULT_NOTIFY_EMAIL };
  }

  const { data: rows } = await supabase
    .from('app_settings')
    .select('key, value')
    .in('key', ['resend_api_key', 'newsletter_from_name']);

  const map = new Map((rows ?? []).map((row) => [row.key, row.value]));
  const encryptedKey = map.get('resend_api_key');
  const fromName = map.get('newsletter_from_name')?.trim();

  if (!encryptedKey) {
    console.warn('[subscription-notify] resend_api_key missing in app_settings');
    return null;
  }

  try {
    const apiKey = await decryptSetting(encryptedKey, encryptionKey);
    const from = fromName ? `${fromName} <${fromEmail}>` : fromEmail;
    return { apiKey, from, replyTo: DEFAULT_NOTIFY_EMAIL };
  } catch (error) {
    console.error(
      '[subscription-notify] resend_api_key decrypt failed — SETTINGS_ENCRYPTION_KEY on Supabase must match Vercel:',
      error
    );
    return null;
  }
}

async function notifyViaSaasApi(params: {
  userId: string;
  planLabel?: string | null;
  amountLabel?: string | null;
}): Promise<boolean> {
  const url = Deno.env.get('SUBSCRIPTION_NOTIFY_URL')?.trim();
  const secret = Deno.env.get('INTERNAL_NOTIFY_SECRET')?.trim();
  if (!url || !secret) return false;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': secret,
      },
      body: JSON.stringify(params),
    });

    if (response.ok) {
      console.info('[subscription-notify] delivered via SaaS API (OVH SMTP)');
      return true;
    }

    console.error('[subscription-notify] SaaS API failed:', await response.text());
    return false;
  } catch (error) {
    console.error('[subscription-notify] SaaS API error:', error);
    return false;
  }
}

export async function sendSubscriptionAdminNotification(
  supabase: SupabaseClient,
  encryptionKey: string,
  params: {
    userId: string;
    planLabel?: string | null;
    amountLabel?: string | null;
  }
): Promise<void> {
  const recipients = await resolveNotifyRecipients(supabase);
  const at = new Date().toISOString();

  if (await notifyViaSaasApi(params)) {
    await persistNotifyLog(supabase, {
      at,
      ok: true,
      recipients,
      source: 'webhook',
    });
    return;
  }

  try {
    const config = await getResendConfig(supabase, encryptionKey);
    if (!config) {
      await persistNotifyLog(supabase, {
        at,
        ok: false,
        recipients,
        error: 'Resend not configured (missing key, sender, or decrypt failed).',
        source: 'webhook',
      });
      console.warn('[subscription-notify] Resend not configured, skipping.');
      return;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('email, first_name, last_name')
      .eq('id', params.userId)
      .maybeSingle();

    const email = profile?.email ?? '';
    const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || email;
    const subject = `Nouvel abonnement Amplitude — ${params.planLabel ?? 'Nouveau client'} — ${name || email || params.userId}`;
    const text = [
      'Un nouvel abonnement vient d\'être activé sur Amplitude.',
      '',
      `Utilisateur : ${name || '—'}`,
      `Email : ${email || '—'}`,
      `ID : ${params.userId}`,
      params.planLabel ? `Offre : ${params.planLabel}` : null,
      params.amountLabel ? `Montant : ${params.amountLabel}` : null,
      '',
      '— Notification automatique Amplitude',
    ]
      .filter(Boolean)
      .join('\n');

    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.from,
        to: recipients,
        subject,
        text,
        html: text.replace(/\n/g, '<br>'),
        ...(email ? { reply_to: email } : { reply_to: config.replyTo }),
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      await persistNotifyLog(supabase, {
        at,
        ok: false,
        recipients,
        error: errorText.slice(0, 500),
        source: 'webhook',
      });
      console.error('[subscription-notify] send failed:', errorText, '→', recipients.join(', '));
      return;
    }

    const payload = (await response.json()) as { id?: string };
    await persistNotifyLog(supabase, {
      at,
      ok: true,
      recipients,
      resendId: payload.id ?? null,
      source: 'webhook',
    });
    console.info('[subscription-notify] sent', payload.id ?? '(no id)', '→', recipients.join(', '));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await persistNotifyLog(supabase, {
      at,
      ok: false,
      recipients,
      error: message,
      source: 'webhook',
    });
    console.error('[subscription-notify] error:', error);
  }
}

function formatAmount(subscription: {
  items: { data: Array<{ price?: { unit_amount?: number | null; currency?: string; recurring?: { interval?: string } } | null }> };
}): string | null {
  const item = subscription.items.data[0];
  if (!item?.price?.unit_amount) return null;
  const currency = (item.price.currency ?? 'eur').toUpperCase();
  const amount = (item.price.unit_amount / 100).toFixed(2);
  const interval = item.price.recurring?.interval === 'year' ? '/an' : '/mois';
  return `${amount} ${currency}${interval}`;
}

export function planLabelFromSubscription(subscription: {
  items: { data: Array<{ price?: { recurring?: { interval?: string } } | null }> };
}): string {
  return subscription.items.data[0]?.price?.recurring?.interval === 'year' ? 'Annuel' : 'Mensuel';
}

export { formatAmount };
