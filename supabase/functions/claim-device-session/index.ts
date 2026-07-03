// Revendique la session pour cet appareil et déconnecte les autres.
// Deploy: supabase functions deploy claim-device-session --project-ref <ref>

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { getPublishableKey, getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type ClaimBody = {
  deviceId?: string;
  deviceName?: string;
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

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Server misconfigured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let body: ClaimBody = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
  const deviceName =
    typeof body.deviceName === 'string' && body.deviceName.trim().length > 0
      ? body.deviceName.trim().slice(0, 120)
      : null;

  if (deviceId.length < 8 || deviceId.length > 128) {
    return new Response(JSON.stringify({ error: 'Invalid deviceId' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const userId = userData.user.id;
  const admin = createClient(supabaseUrl, serviceRoleKey);

  const { error: profileError } = await admin
    .from('profiles')
    .update({
      active_device_id: deviceId,
      active_device_at: new Date().toISOString(),
      active_device_name: deviceName,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  if (profileError) {
    console.error('[claim-device-session] profile update failed', profileError);
    return new Response(JSON.stringify({ error: 'Failed to claim device' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { error: signOutError } = await admin.auth.admin.signOut(userId, 'others');
  if (signOutError) {
    console.error('[claim-device-session] signOut others failed', signOutError);
    return new Response(JSON.stringify({ error: 'Failed to revoke other sessions' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ ok: true, deviceId }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
