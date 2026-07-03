// Deploy: supabase functions deploy setup-initial-password --no-verify-jwt

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';
import { stripeCorsHeaders } from '../_shared/stripeSubscription.ts';
import {
  findProfileByEmail,
  normalizeEmail,
  resolveAuthUserIdByEmail,
} from '../_shared/stripeUser.ts';

const MIN_PASSWORD_LENGTH = 6;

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
  const serviceRoleKey = getSecretKey();
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Server misconfigured' }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let body: { email?: string; password?: string } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const email = normalizeEmail(body.email ?? '');
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !email.includes('@')) {
    return new Response(JSON.stringify({ error: 'Invalid email' }), {
      status: 400,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return new Response(JSON.stringify({ error: 'Password too short' }), {
      status: 400,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  let profile = await findProfileByEmail(admin, email);

  if (!profile) {
    const userId = await resolveAuthUserIdByEmail(admin, email);
    if (!userId) {
      return new Response(JSON.stringify({ error: 'Account not found' }), {
        status: 404,
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await admin.from('profiles').upsert(
      {
        id: userId,
        email,
        subscription_status: 'none',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    profile = await findProfileByEmail(admin, email);
  }

  if (!profile) {
    return new Response(JSON.stringify({ error: 'Account not found' }), {
      status: 404,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (profile.password_set_at) {
    return new Response(JSON.stringify({ error: 'Password already set' }), {
      status: 409,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { error: authError } = await admin.auth.admin.updateUserById(profile.id, {
    password,
  });

  if (authError) {
    console.error('[setup-initial-password] updateUserById failed', authError.message);
    return new Response(JSON.stringify({ error: 'Could not set password' }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { error: profileError } = await admin
    .from('profiles')
    .update({
      password_set_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', profile.id);

  if (profileError) {
    console.error('[setup-initial-password] profile update failed', profileError.message);
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
  });
});
