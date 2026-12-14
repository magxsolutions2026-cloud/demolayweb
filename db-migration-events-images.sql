-- Photos for events (posters, pubmats), posted from the admin event form.
-- Run once in the Supabase SQL editor.
ALTER TABLE events ADD COLUMN IF NOT EXISTS image_urls JSONB;
