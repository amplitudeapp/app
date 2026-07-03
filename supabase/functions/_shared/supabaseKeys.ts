/** Lit les clés API Supabase (legacy ou nouvelles clés `sb_*`). */
export function getSupabaseUrl(): string | null {
  return Deno.env.get('SUPABASE_URL') ?? null;
}

export function getPublishableKey(): string | null {
  const legacy = Deno.env.get('SUPABASE_ANON_KEY');
  if (legacy) return legacy;

  const raw = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');
  if (!raw) return null;

  try {
    const keys = JSON.parse(raw) as Record<string, string>;
    return keys.default ?? Object.values(keys)[0] ?? null;
  } catch {
    return null;
  }
}

export function getSecretKey(): string | null {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;

  const raw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (!raw) return null;

  try {
    const keys = JSON.parse(raw) as Record<string, string>;
    return keys.default ?? Object.values(keys)[0] ?? null;
  } catch {
    return null;
  }
}
