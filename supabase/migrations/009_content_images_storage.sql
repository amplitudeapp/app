-- Images CMS (couvertures méthodes, miniatures séances)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'content-images',
  'content-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "content_images_public_read"
  on storage.objects for select
  using (bucket_id = 'content-images');

create policy "content_images_authenticated_upload"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'content-images');

create policy "content_images_authenticated_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'content-images');

create policy "content_images_authenticated_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'content-images');
