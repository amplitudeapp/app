-- Goniometer handle positions, so a past measurement can be redrawn on its
-- photo (before/after comparison). Stored as normalised 0–1 coordinates:
-- [{"x":0.28,"y":0.72},{"x":0.5,"y":0.45},{"x":0.72,"y":0.78}] = A, B (vertex), C.
-- Nullable on purpose: measurements recorded before this migration have no
-- points and are displayed without the angle overlay.
alter table public.progress_measurements
  add column if not exists points jsonb;
