#!/usr/bin/env bash
# Smoke test: with only the public anon key, no private table may return rows.
# Usage: scripts/check-db-exposure.sh   (reads EXPO_PUBLIC_SUPABASE_* from .env)
set -euo pipefail
cd "$(dirname "$0")/.."

env_value() { grep -h "^$1=" .env* 2>/dev/null | head -1 | cut -d= -f2-; }
URL="${EXPO_PUBLIC_SUPABASE_URL:-$(env_value EXPO_PUBLIC_SUPABASE_URL)}"
KEY="${EXPO_PUBLIC_SUPABASE_ANON_KEY:-$(env_value EXPO_PUBLIC_SUPABASE_ANON_KEY)}"

PRIVATE_TABLES=(
  videos exercises video_exercises profiles
  community_posts community_comments community_likes community_posts_feed
  stripe_products stripe_promo_codes
)

failed=0
for table in "${PRIVATE_TABLES[@]}"; do
  headers=$(curl -s -o /dev/null -D - "$URL/rest/v1/$table?select=*&limit=1" \
    -H "apikey: $KEY" -H "Prefer: count=exact")
  total=$(printf '%s' "$headers" | tr -d '\r' | awk 'tolower($1)=="content-range:" {split($2, a, "/"); print a[2]}')
  if [[ -n "$total" && "$total" != "0" ]]; then
    echo "EXPOSED  $table ($total rows readable without an account)"
    failed=1
  else
    echo "ok       $table"
  fi
done

exit $failed
