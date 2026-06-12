-- Photos de mesures de progression (angle / goniomètre)
-- Idempotent : safe to re-run in SQL Editor

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'progress-photos',
  'progress-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "progress_photos_insert_own" on storage.objects;
create policy "progress_photos_insert_own"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'progress-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "progress_photos_select_own" on storage.objects;
create policy "progress_photos_select_own"
on storage.objects for select
to authenticated
using (
  bucket_id = 'progress-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "progress_photos_delete_own" on storage.objects;
create policy "progress_photos_delete_own"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'progress-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);
