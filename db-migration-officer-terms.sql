-- Officer terms + term reports (outstanding officers, fund turnover to the next term).
-- Postgres (Supabase). Apply by hand once; safe to re-run.
BEGIN;

CREATE TABLE IF NOT EXISTS officer_terms (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  -- Fund received from the previous term.
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  -- Fund passed to the next term; set when the term is closed.
  turnover_amount NUMERIC(12,2),
  turnover_note TEXT,
  highlights TEXT,
  status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS term_officers (
  id SERIAL PRIMARY KEY,
  term_id INT NOT NULL REFERENCES officer_terms(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  position VARCHAR(255) NOT NULL,
  photo_url VARCHAR(512),
  is_outstanding BOOLEAN NOT NULL DEFAULT FALSE,
  citation TEXT,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_term_officers_term ON term_officers (term_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_officer_terms_dates ON officer_terms (start_date, end_date);

COMMIT;

-- The newsletter feature was removed from the site. Its data is kept.
-- To delete it for good, run these two lines yourself:
-- DROP TABLE IF EXISTS subscribers;
-- ALTER TABLE news DROP COLUMN IF EXISTS newsletter_sent_at;
