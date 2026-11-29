-- Payment QR codes per drive + optional DeMolay ID photo on orders.
-- Postgres (Supabase). Apply by hand once; safe to re-run.
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS payment_methods JSONB;
ALTER TABLE campaign_orders ADD COLUMN IF NOT EXISTS id_photo_path VARCHAR(512);
