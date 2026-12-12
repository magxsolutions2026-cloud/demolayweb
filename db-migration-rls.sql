-- Turn on Row Level Security (RLS) for every table in the public schema.
-- Postgres (Supabase). Apply by hand in the Supabase SQL Editor; safe to re-run.
--
-- Why: Supabase also serves the public schema through its REST API (PostgREST). With RLS off, anyone
-- holding the project's public "anon" key could read or change tables directly (petitioners' details,
-- orders, admin password hashes). With RLS on and no policies, that API returns nothing.
--
-- The website is not affected: it connects through DATABASE_URL as the table owner, which RLS does not
-- apply to, and file uploads use the service_role key, which also bypasses RLS.
-- Re-run this after creating new tables (or add ENABLE ROW LEVEL SECURITY to the new migration).

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- Check: every row should show rls_on = true.
SELECT tablename, rowsecurity AS rls_on FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;
