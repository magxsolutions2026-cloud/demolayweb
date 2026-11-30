-- Drop tables the site no longer uses (run once in the Supabase SQL editor).
--   news         News was removed from the site and admin (commit 5820ba6).
--   gallery      Never read or written by the app.
--   subscribers  The newsletter feature is gone; nothing reads or writes it.
-- Dropping a table also drops its indexes and triggers. This cannot be undone,
-- so export any rows you want to keep first (Table editor -> Export to CSV).

BEGIN;

DROP TABLE IF EXISTS news;
DROP TABLE IF EXISTS gallery;
DROP TABLE IF EXISTS subscribers;

COMMIT;
