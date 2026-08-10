-- Only « Programmes signatures » is a real structured program, run week after
-- week and finishable. Every other section is a course library: members pick
-- what fits their goal, so a percentage, a "Semaine X/12" or a "programme
-- terminé" there is meaningless — and misleading.
--
-- Default false on purpose: a section created later stays a library until
-- someone explicitly says otherwise. We never want a progression to appear by
-- accident on a catalogue.
alter table public.methods
  add column if not exists tracks_progress boolean not null default false;

update public.methods
  set tracks_progress = true
  where id = 'meth-grand-ecart';
