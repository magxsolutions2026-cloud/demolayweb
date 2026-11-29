-- "Ready to claim" status + proof of payment on fundraiser orders.
-- Postgres (Supabase). Apply by hand once; safe to re-run.
BEGIN;

DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'campaign_orders'::regclass AND contype = 'c'
             AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE campaign_orders DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE campaign_orders
  ADD CONSTRAINT campaign_orders_status_check
  CHECK (status IN ('pending', 'paid', 'ready', 'claimed', 'cancelled'));

ALTER TABLE campaign_orders
  ADD COLUMN IF NOT EXISTS ready_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_ref VARCHAR(64),
  ADD COLUMN IF NOT EXISTS payment_proof_path VARCHAR(512),
  ADD COLUMN IF NOT EXISTS payment_submitted_at TIMESTAMPTZ;

COMMIT;
