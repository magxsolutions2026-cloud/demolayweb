-- Adds the 'Initiated' petitioner status: an approved petitioner who passed initiation is a Sir Knight.
-- Flow: Pending -> Approved (petitioner, consent emailed) -> Initiated (Sir Knight).
-- Postgres (Supabase). Apply by hand once; safe to re-run.
BEGIN;

DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'petitioners'::regclass AND contype = 'c'
             AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE petitioners DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE petitioners
  ADD CONSTRAINT petitioners_status_check CHECK (status IN ('Pending', 'Approved', 'Initiated', 'Declined'));

COMMIT;
