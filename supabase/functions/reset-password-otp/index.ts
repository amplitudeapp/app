// Deploy: supabase functions deploy reset-password-otp --no-verify-jwt

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { getPublishableKey, getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';
import { stripeCorsHeaders } from '../_shared/stripeSubscription.ts';
import { normalizeEmail, resolveAuthUserIdByEmail } from '../_shared/stripeUser.ts';

const MIN_PASSWORD_LENGTH = 6;

async function verifyRecoveryCode(
  supabaseUrl: string,
  anonKey: string,
  email: string,
  token: string
) {
  const anon = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const attempts = ['recovery', 'email'] as const;
  let lastError: Error | null = null;

  for (const type of attempts) {
    const { data, error } = await anon.auth.verifyOtp({
      email,
      token,
      type,
    });
    if (!error && data.user) {
      return data.user;
    }
    if (error) {
      lastError = error;
    }
  }

  const message = lastError?.message?.toLowerCase() ?? '';
  if (
    message.includes('expired') ||
    message.includes('invalid') ||
    message.includes('already been used')
  ) {
    throw new Error('Invalid or expired code');
  }

  throw new Error(lastError?.message ?? 'Invalid or expired code');
}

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
  const anonKey = getPublishableKey();
  const serviceRoleKey = getSecretKey();

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Server misconfigured' }), {
      status: 500,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let body: { email?: string; token?: string; password?: string } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const email = normalizeEmail(body.email ?? '');
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !email.includes('@')) {
    return new Response(JSON.stringify({ error: 'Invalid email' }), {
      status: 400,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (!/^\d{6,8}$/.test(token)) {
    return new Response(JSON.stringify({ error: 'Invalid or expired code' }), {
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

  try {
    const userId = await resolveAuthUserIdByEmail(admin, email);
    if (!userId) {
      return new Response(JSON.stringify({ error: 'Account not found' }), {
        status: 404,
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const verifiedUser = await verifyRecoveryCode(supabaseUrl, anonKey, email, token);
    if (verifiedUser.id !== userId) {
      return new Response(JSON.stringify({ error: 'Invalid or expired code' }), {
        status: 403,
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { error: authError } = await admin.auth.admin.updateUserById(userId, {
      password,
    });

    if (authError) {
      console.error('[reset-password-otp] updateUserById failed', authError.message);
      return new Response(JSON.stringify({ error: 'Could not set password' }), {
        status: 500,
        headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await admin
      .from('profiles')
      .update({
        password_set_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[reset-password-otp]', message);
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
