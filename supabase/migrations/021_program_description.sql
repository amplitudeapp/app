-- Description propre à chaque programme (distincte de la méthode).
alter table public.programs
  add column if not exists description text;
