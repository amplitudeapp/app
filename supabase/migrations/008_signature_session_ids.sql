-- Plusieurs cours signature par méthode (comme complementary_session_ids)

alter table public.programs
  add column if not exists signature_session_ids text[] default '{}';

update public.programs
set signature_session_ids = array[signature_session_id]
where signature_session_id is not null
  and signature_session_id <> ''
  and coalesce(array_length(signature_session_ids, 1), 0) = 0;
