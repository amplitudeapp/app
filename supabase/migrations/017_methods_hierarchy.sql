-- Méthode = sujet (ex. « Grand écart latéral »). Programme = cursus dans une méthode.
create table if not exists public.methods (
  id text primary key,
  title text not null,
  subtitle text,
  goal text not null,
  description text,
  cover_image_url text,
  tagline text,
  is_premium boolean not null default true,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.programs
  add column if not exists method_id text;

insert into public.methods (
  id,
  title,
  subtitle,
  goal,
  description,
  cover_image_url,
  tagline,
  is_premium,
  status,
  published_at,
  sort_order,
  created_at,
  updated_at
)
select
  case when id like 'prog-%' then 'meth-' || substring(id from 6) else 'meth-' || id end,
  title,
  subtitle,
  goal,
  description,
  cover_image_url,
  tagline,
  is_premium,
  'published',
  null,
  sort_order,
  created_at,
  updated_at
from public.programs
on conflict (id) do nothing;

update public.programs p
set method_id = case when p.id like 'prog-%' then 'meth-' || substring(p.id from 6) else 'meth-' || p.id end
where method_id is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'programs_method_id_fkey'
  ) then
    alter table public.programs
      add constraint programs_method_id_fkey
      foreign key (method_id) references public.methods (id) on delete cascade;
  end if;
end $$;

alter table public.programs drop column if exists subtitle;
alter table public.programs drop column if exists goal;
alter table public.programs drop column if exists description;
alter table public.programs drop column if exists cover_image_url;
alter table public.programs drop column if exists tagline;
alter table public.programs drop column if exists is_premium;
alter table public.programs drop column if exists status;
alter table public.programs drop column if exists published_at;

alter table public.methods enable row level security;

drop policy if exists "methods_read" on public.methods;
create policy "methods_read" on public.methods for select using (true);

drop trigger if exists methods_updated_at on public.methods;
create trigger methods_updated_at
  before update on public.methods
  for each row execute function public.set_updated_at();
