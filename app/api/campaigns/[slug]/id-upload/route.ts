import { NextResponse } from 'next/server';
import { todayIsoDate } from '@/lib/campaigns';
import { query } from '@/lib/db';
import {
  checkImageFile,
  describeStorageError,
  getSupabase,
  PRIVATE_ID_BUCKET,
  storageFileName,
  uploadToStorage,
} from '@/lib/storage';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 10;
const hits = new Map<string, number[]>();

/** Small per-instance limit so the public endpoint can't be used as free file hosting. */
function rateLimited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_PER_WINDOW;
}

/** Buyer's optional DeMolay ID photo. Stored in a private bucket; returns the storage path for the order. */
export async function POST(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (rateLimited(ip)) return NextResponse.json({ error: 'Too many uploads. Please wait a few minutes.' }, { status: 429 });

  const [campaign] = await query<{ status: string; campaign_type: string; start_date: string; end_date: string }>(
    'SELECT status, campaign_type, start_date, end_date FROM campaigns WHERE slug = ? LIMIT 1',
    [slug],
  );
  const today = todayIsoDate();
  if (!campaign || campaign.campaign_type !== 'sale' || campaign.status !== 'active' || today < campaign.start_date || today > campaign.end_date) {
    return NextResponse.json({ error: 'This fundraiser is not taking orders right now.' }, { status: 409 });
  }

  const file = (await request.formData()).get('file');
  const problem = checkImageFile(file);
  if (problem || !(file instanceof File)) return NextResponse.json({ error: problem ?? 'No file provided' }, { status: 400 });

  const path = `${slug}/${storageFileName('demolay-id', file.type)}`;
  try {
    await uploadToStorage(getSupabase(), path, Buffer.from(await file.arrayBuffer()), file.type, PRIVATE_ID_BUCKET);
  } catch (err) {
    console.error('[api/campaigns/id-upload] failed:', err);
    return NextResponse.json({ error: describeStorageError(err) }, { status: 500 });
  }
  return NextResponse.json({ path });
}
