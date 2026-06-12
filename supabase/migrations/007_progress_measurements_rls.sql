-- RLS explicite INSERT/UPDATE sur progress_measurements (évite les refus silencieux)
-- Idempotent : safe to re-run in SQL Editor

drop policy if exists "measurements_own" on public.progress_measurements;
drop policy if exists "measurements_select_own" on public.progress_measurements;
drop policy if exists "measurements_insert_own" on public.progress_measurements;
drop policy if exists "measurements_update_own" on public.progress_measurements;
drop policy if exists "measurements_delete_own" on public.progress_measurements;

create policy "measurements_select_own"
on public.progress_measurements
for select
to authenticated
using (auth.uid() = user_id);

create policy "measurements_insert_own"
on public.progress_measurements
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "measurements_update_own"
on public.progress_measurements
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "measurements_delete_own"
on public.progress_measurements
for delete
to authenticated
using (auth.uid() = user_id);
