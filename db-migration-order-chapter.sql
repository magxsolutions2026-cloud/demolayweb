-- Buyer's chapter on fundraiser orders. Postgres (Supabase). Apply by hand once; safe to re-run.
ALTER TABLE campaign_orders ADD COLUMN IF NOT EXISTS buyer_chapter VARCHAR(255);
