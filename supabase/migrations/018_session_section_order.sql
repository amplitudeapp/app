-- Ordre des blocs de séances dans un programme (mobilité → cours guidé → trainings).
alter table public.programs
  add column if not exists session_section_order text[] default '{mobility,signature,complementary}';

update public.programs
set session_section_order = '{mobility,signature,complementary}'
where session_section_order is null
   or session_section_order = '{signature,mobility,complementary}';
