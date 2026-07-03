-- Accès gratuit / premium par séance (cours guidé, mobilité, training)

alter table public.videos
  add column if not exists is_premium boolean not null default true;

-- Conserve le cours offert historique si présent
update public.videos
set is_premium = false
where id = 'vid-recovery-signature';
