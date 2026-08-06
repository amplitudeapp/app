-- Separate PUBLIC bucket for photos a member deliberately shares in the
-- community feed.
--
-- The progress-photos bucket stays private and is never touched: it holds body
-- photos that were taken for private measurement, and flipping it to public
-- would retroactively expose every member's photos. Sharing copies the chosen
-- file here instead, so only what was explicitly shared is readable.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-photos',
  'community-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "community_photos_public_read" on storage.objects;
create policy "community_photos_public_read"
  on storage.objects for select
  using (bucket_id = 'community-photos');

drop policy if exists "community_photos_insert_own" on storage.objects;
create policy "community_photos_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'community-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Needed so removing a post also removes the shared copy: a public URL stays
-- reachable forever otherwise.
drop policy if exists "community_photos_delete_own" on storage.objects;
create policy "community_photos_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'community-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
