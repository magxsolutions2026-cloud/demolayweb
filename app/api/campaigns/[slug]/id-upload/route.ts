import { NextResponse } from 'next/server';
import { todayIsoDate } from '@/lib/campaigns';
import { query } from '@/lib/db';
import { clientIp, rateLimit } from '@/lib/rateLimit';
import {
  checkImageFile,
  describeStorageError,
  getSupabase,
  PRIVATE_ID_BUCKET,
  storageFileName,
  uploadToStorage,
} from '@/lib/storage';

/** Buyer's optional DeMolay ID photo. Stored in a private bucket; returns the storage path for the order. */
export async function POST(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (rateLimit(`id-upload:${clientIp(request)}`, 10, 10 * 60 * 1000)) return NextResponse.json({ error: 'Too many uploads. Please wait a few minutes.' }, { status: 429 });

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
