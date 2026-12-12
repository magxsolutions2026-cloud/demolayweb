-- Remove the outstanding officers feature's columns from term_officers.
-- Postgres (Supabase). Run once in the SQL editor; safe to re-run.
-- This deletes every stored outstanding flag and citation and cannot be undone.
ALTER TABLE term_officers
  DROP COLUMN IF EXISTS is_outstanding,
  DROP COLUMN IF EXISTS citation;
