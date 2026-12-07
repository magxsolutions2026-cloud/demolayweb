-- Link an expense to a fundraiser (optional), so each fundraiser can show its costs and net.
-- Postgres (Supabase). Apply by hand once, before deploying the code that uses it; safe to re-run.
BEGIN;

ALTER TABLE disbursements
  ADD COLUMN IF NOT EXISTS campaign_id INTEGER REFERENCES campaigns(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_disbursements_campaign ON disbursements (campaign_id);

COMMIT;
