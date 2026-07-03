// Deploy: supabase functions deploy check-auth-email --no-verify-jwt

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { getSecretKey, getSupabaseUrl } from '../_shared/supabaseKeys.ts';
import { stripeCorsHeaders } from '../_shared/stripeSubscription.ts';
import {
  findProfileByEmail,
  normalizeEmail,
  resolveAuthUserIdByEmail,
} from '../_shared/stripeUser.ts';

type AuthEmailStatus = 'not_found' | 'password_login' | 'password_setup';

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

  let body: { email?: string } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const email = normalizeEmail(body.email ?? '');
  if (!email || !email.includes('@')) {
    return new Response(JSON.stringify({ error: 'Invalid email', status: 'not_found' as AuthEmailStatus }), {
      status: 400,
      headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const profile = await findProfileByEmail(admin, email);

  let status: AuthEmailStatus = 'not_found';

  if (profile) {
    status = profile.password_set_at ? 'password_login' : 'password_setup';
  } else {
    const userId = await resolveAuthUserIdByEmail(admin, email);
    if (userId) {
      status = 'password_setup';
    }
  }

  return new Response(JSON.stringify({ status }), {
    status: 200,
    headers: { ...stripeCorsHeaders, 'Content-Type': 'application/json' },
  });
});
