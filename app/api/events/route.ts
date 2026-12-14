import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { parseEventImages } from '@/lib/eventImages';

export async function GET() {
  const rows = await query<{ image_urls: unknown }>(
    'SELECT id, title, event_date, event_time, location, description, category, image_urls FROM events ORDER BY event_date ASC, id ASC'
  );
  return NextResponse.json({ events: rows.map((e) => ({ ...e, image_urls: parseEventImages(e.image_urls) })) });
}
