-- Year a member received the DeMolay Degree (became a Sir Knight). NULL until initiated.
-- Postgres (Supabase). Apply by hand once; safe to re-run.
ALTER TABLE petitioners ADD COLUMN IF NOT EXISTS degree_year SMALLINT
  CHECK (degree_year IS NULL OR degree_year BETWEEN 1919 AND 2100);
