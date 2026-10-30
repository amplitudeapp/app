#!/usr/bin/env bash
# Rebuilds a local database from every migration and runs the pgTAP tests.
# Needs Docker running. Migrations are applied with psql because duplicate
# version prefixes (006, 007, 027) make the Supabase CLI runner refuse them.
set -euo pipefail
cd "$(dirname "$0")/.."

DB=postgresql://postgres:postgres@127.0.0.1:54322/postgres
EXCLUDED=studio,imgproxy,mailpit,edge-runtime,logflare,vector,realtime,supavisor,postgres-meta

supabase start -x "$EXCLUDED" >/dev/null 2>&1
supabase db reset >/dev/null 2>&1

for migration in supabase/migrations/[0-9]*.sql; do
  psql "$DB" -X -q -v ON_ERROR_STOP=1 -f "$migration" >/dev/null 2>&1 \
    || { echo "Migration failed: $migration"; psql "$DB" -X -q -v ON_ERROR_STOP=1 -f "$migration"; exit 1; }
done

status=0
for test in supabase/tests/*.test.sql; do
  output=$(psql "$DB" -X -q -t -f "$test" 2>&1)
  echo "$output" | grep -E '^ *(ok|not ok|#)' | sed 's/^ *//'
  if echo "$output" | grep -qE 'not ok|ERROR'; then status=1; fi
done
exit $status
