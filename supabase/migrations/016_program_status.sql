-- Publication des méthodes dans l'app mobile (draft = invisible, published = visible).
alter table public.programs
  add column if not exists status text not null default 'draft'
  check (status in ('draft', 'published'));

alter table public.programs
  add column if not exists published_at timestamptz;

update public.programs
set status = 'published',
    published_at = coalesce(published_at, now())
where status = 'draft';
