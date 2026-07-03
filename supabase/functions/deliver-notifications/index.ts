// Process notification outbox + weekly cron reminders
// Deploy: supabase functions deploy deliver-notifications --no-verify-jwt
// Schedule (Supabase Dashboard → Cron): 0 8 * * *  (daily 8h UTC)
// Secret: NOTIFICATION_CRON_SECRET (optional, pass as ?secret= or header)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { sendExpoPushBatch, type ExpoPushMessage } from '../_shared/expoPush.ts';
import { getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const cronSecret = Deno.env.get('NOTIFICATION_CRON_SECRET');
  if (cronSecret) {
    const url = new URL(req.url);
    const provided = url.searchParams.get('secret') ?? req.headers.get('x-cron-secret');
    if (provided !== cronSecret) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  const supabaseUrl = getSupabaseUrl();
  const serviceRoleKey = getSecretKey();
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Missing Supabase env' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const runCron = req.method === 'POST';

  try {
    let cronEnqueued = { methodReminders: 0, premiumUpsell: 0 };

    if (runCron) {
      const { data: methodCount } = await supabase.rpc('enqueue_method_progress_reminders');
      const { data: upsellCount } = await supabase.rpc('enqueue_premium_upsell_reminders');
      cronEnqueued = {
        methodReminders: methodCount ?? 0,
        premiumUpsell: upsellCount ?? 0,
      };
    }

    const { data: pending, error: fetchError } = await supabase
      .from('notification_outbox')
      .select('id, user_id, title, body, data, type')
      .is('sent_at', null)
      .lte('scheduled_for', new Date().toISOString())
      .order('scheduled_for', { ascending: true })
      .limit(100);

    if (fetchError) {
      throw new Error(fetchError.message);
    }

    if (!pending?.length) {
      return new Response(JSON.stringify({ sent: 0, cronEnqueued }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userIds = [...new Set(pending.map((row) => row.user_id))];
    const { data: tokens, error: tokenError } = await supabase
      .from('push_tokens')
      .select('user_id, expo_push_token')
      .in('user_id', userIds);

    if (tokenError) throw new Error(tokenError.message);

    const tokensByUser = new Map<string, string[]>();
    for (const row of tokens ?? []) {
      const list = tokensByUser.get(row.user_id) ?? [];
      list.push(row.expo_push_token);
      tokensByUser.set(row.user_id, list);
    }

    const messages: ExpoPushMessage[] = [];
    const messageMeta: { outboxId: string; token: string }[] = [];
    const staleTokens = new Set<string>();

    for (const row of pending) {
      const userTokens = tokensByUser.get(row.user_id) ?? [];
      for (const token of userTokens) {
        messages.push({
          to: token,
          title: row.title,
          body: row.body,
          data: { ...(row.data as Record<string, unknown>), type: row.type },
          sound: 'default',
          channelId: 'default',
        });
        messageMeta.push({ outboxId: row.id, token });
      }
    }

    let sent = 0;
    const failedOutbox = new Set<string>();

    if (messages.length > 0) {
      const tickets = await sendExpoPushBatch(messages);
      const outboxSent = new Set<string>();
      const outboxDeliveredTo = new Map<string, number>();
      const outboxFailedFor = new Map<string, number>();

      tickets.forEach((ticket, index) => {
        const meta = messageMeta[index];
        if (ticket.status === 'ok') {
          outboxSent.add(meta.outboxId);
          outboxDeliveredTo.set(meta.outboxId, (outboxDeliveredTo.get(meta.outboxId) ?? 0) + 1);
        } else {
          outboxFailedFor.set(meta.outboxId, (outboxFailedFor.get(meta.outboxId) ?? 0) + 1);
          failedOutbox.add(meta.outboxId);
          console.error('[deliver-notifications] ticket error:', ticket.message, meta);
          if (ticket.details?.error === 'DeviceNotRegistered') {
            staleTokens.add(meta.token);
          }
        }
      });

      if (staleTokens.size > 0) {
        await supabase.from('push_tokens').delete().in('expo_push_token', [...staleTokens]);
      }

      for (const outboxId of outboxSent) {
        const delivered = outboxDeliveredTo.get(outboxId) ?? 0;
        const failed = outboxFailedFor.get(outboxId) ?? 0;
        if (delivered > 0) {
          await supabase
            .from('notification_outbox')
            .update({
              sent_at: new Date().toISOString(),
              error: failed > 0 ? 'partial_delivery' : null,
            })
            .eq('id', outboxId);
          sent += 1;
        }
      }

      for (const outboxId of failedOutbox) {
        if (!outboxSent.has(outboxId)) {
          await supabase
            .from('notification_outbox')
            .update({ error: 'expo_push_failed' })
            .eq('id', outboxId);
        }
      }
    } else {
      for (const row of pending) {
        await supabase
          .from('notification_outbox')
          .update({ error: 'no_push_token' })
          .eq('id', row.id);
      }
    }

    return new Response(JSON.stringify({ sent, pending: pending.length, cronEnqueued }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[deliver-notifications]', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
