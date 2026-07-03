-- Associer chaque mesure à une méthode (Grand écart, Pancake, etc.)
alter table public.progress_measurements
  add column if not exists method_id text references public.methods(id) on delete set null;

create index if not exists progress_measurements_method_id_idx
  on public.progress_measurements(method_id);
