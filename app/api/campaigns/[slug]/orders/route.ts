import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { OrderError, parseOrderLines, placeCampaignOrder } from '@/lib/campaignOrders';
import { parsePaymentMethods, todayIsoDate } from '@/lib/campaigns';
import { logFundActivity } from '@/lib/fundActivityLog';
import { query } from '@/lib/db';
import { looksLikeEmail, sanitizeEmail, sanitizePhone, sanitizeText, sanitizeTitle } from '@/lib/fundsValidation';
import { clientIp, rateLimit } from '@/lib/rateLimit';
import { TURNSTILE_FAILED, verifyTurnstile } from '@/lib/turnstile';

type CampaignRow = {
  id: number;
  name: string;
  slug: string;
  campaign_type: string;
  status: string;
  start_date: string;
  end_date: string;
  payment_methods: unknown;
};

export async function POST(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  // Bots fill every field; people never see this one. Pretend success so they don't retry.
  if (String(payload.website ?? '').trim()) {
    return NextResponse.json({ success: true, orderId: 0, referenceCode: 'DM47-00000', totalAmount: 0, items: [], paymentMethods: [], emailed: false });
  }
  if (rateLimit(`order:${clientIp(request)}`, 8, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many orders from this device. Please wait a few minutes.' }, { status: 429 });
  }
  if (!(await verifyTurnstile(request, payload.turnstileToken))) return NextResponse.json({ error: TURNSTILE_FAILED }, { status: 400 });

  const [campaign] = await query<CampaignRow>(
    `SELECT id, name, slug, campaign_type, status, start_date, end_date, payment_methods
     FROM campaigns WHERE slug = ? LIMIT 1`,
    [slug],
  );

  if (!campaign || campaign.campaign_type !== 'sale') {
    return NextResponse.json({ error: 'Fundraiser not found.' }, { status: 404 });
  }
  const today = todayIsoDate();
  if (campaign.status !== 'active' || today < campaign.start_date || today > campaign.end_date) {
    return NextResponse.json({ error: 'This fundraiser is not taking orders right now.' }, { status: 409 });
  }

  const buyerName = sanitizeTitle(payload.name ?? payload.brother_name);
  const chapter = sanitizeTitle(payload.chapter);
  const email = sanitizeEmail(payload.email);
  const phone = sanitizePhone(payload.phone) || null;
  const notes = sanitizeText(payload.notes).slice(0, 1000) || null;
  // Optional DeMolay ID photo, uploaded first to the private bucket under this drive's folder.
  const rawIdPath = String(payload.id_photo_path ?? '').trim();
  const idPhotoPath =
    rawIdPath && rawIdPath.startsWith(`${slug}/`) && /^[a-z0-9-]+\/[A-Za-z0-9._-]+$/.test(rawIdPath) ? rawIdPath.slice(0, 512) : null;

  if (!buyerName) return NextResponse.json({ error: 'Please enter your name.' }, { status: 400 });
  if (!chapter) return NextResponse.json({ error: 'Please enter your chapter.' }, { status: 400 });
  if (!email || !looksLikeEmail(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }

  try {
    const wanted = parseOrderLines(payload.items);
    const result = await placeCampaignOrder(campaign.id, { name: buyerName, chapter, email, phone, notes, idPhotoPath }, wanted);

    const itemCount = result.lines.reduce((n, l) => n + l.quantity, 0);
    await logFundActivity('order', `New order ${result.referenceCode} for ${campaign.name}: ${buyerName}, ${itemCount} item(s)`);
    publishAdminRealtime('orders');
    revalidatePath('/');
    const paymentMethods = parsePaymentMethods(campaign.payment_methods);


    return NextResponse.json({
      success: true,
      orderId: result.orderId,
      referenceCode: result.referenceCode,
      totalAmount: result.total,
      items: result.lines,
      paymentMethods,
      emailed: false,
    });
  } catch (error) {
    if (error instanceof OrderError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[api/campaigns/[slug]/orders] POST failed:', error);
    return NextResponse.json({ error: 'Could not place the order. Please try again.' }, { status: 500 });
  }
}
