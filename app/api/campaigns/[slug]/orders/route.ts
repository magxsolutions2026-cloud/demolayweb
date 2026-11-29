import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { generateReferenceCode, parsePaymentMethods, todayIsoDate } from '@/lib/campaigns';
import { logFundActivity } from '@/lib/fundActivityLog';
import { query, withTransaction } from '@/lib/db';
import {
  looksLikeEmail,
  parsePositiveInt,
  parseProductOptions,
  sanitizeEmail,
  sanitizePhone,
  sanitizeText,
  sanitizeTitle,
} from '@/lib/fundsValidation';
import { sendOrderConfirmationEmail, siteUrl } from '@/lib/orderEmail';
import { clientIp, rateLimit } from '@/lib/rateLimit';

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

type ProductRow = {
  id: number;
  name: string;
  price: string | number;
  option_label: string | null;
  options: string | null;
  stock_limit: number | null;
  is_active: boolean;
};

class OrderError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const MAX_LINES = 20;
const MAX_QTY = 24;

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

  const rawItems = Array.isArray(payload.items) ? payload.items.slice(0, MAX_LINES) : [];
  if (rawItems.length === 0) return NextResponse.json({ error: 'Your order is empty.' }, { status: 400 });

  // Merge duplicate lines (same product + option).
  const wanted = new Map<string, { productId: number; option: string | null; quantity: number }>();
  for (const raw of rawItems as Record<string, unknown>[]) {
    const productId = Number(raw?.productId);
    const quantity = parsePositiveInt(raw?.quantity, MAX_QTY);
    if (!Number.isInteger(productId) || !quantity) {
      return NextResponse.json({ error: `Each item needs a quantity from 1 to ${MAX_QTY}.` }, { status: 400 });
    }
    const option = raw?.option ? String(raw.option).trim().slice(0, 40) : null;
    const key = `${productId}::${option ?? ''}`;
    const prev = wanted.get(key);
    wanted.set(key, { productId, option, quantity: (prev?.quantity ?? 0) + quantity });
  }

  try {
    const result = await withTransaction(async (tx) => {
      const ids = [...new Set([...wanted.values()].map((w) => w.productId))];
      // Lock the product rows so two buyers cannot both take the last unit.
      const products = await tx.query<ProductRow>(
        `SELECT id, name, price, option_label, options, stock_limit, is_active
         FROM campaign_products
         WHERE campaign_id = ? AND id IN (${ids.map(() => '?').join(', ')})
         FOR UPDATE`,
        [campaign.id, ...ids],
      );
      const byId = new Map(products.map((p) => [Number(p.id), p]));

      const soldRows = await tx.query<{ product_id: number; sold: number }>(
        `SELECT i.product_id, COALESCE(SUM(i.quantity), 0)::int AS sold
         FROM campaign_order_items i JOIN campaign_orders o ON o.id = i.order_id
         WHERE o.status <> 'cancelled' AND i.product_id IN (${ids.map(() => '?').join(', ')})
         GROUP BY i.product_id`,
        ids,
      );
      const sold = new Map(soldRows.map((r) => [Number(r.product_id), Number(r.sold)]));
      const takenNow = new Map<number, number>();

      const lines = [...wanted.values()].map((w) => {
        const product = byId.get(w.productId);
        if (!product || !product.is_active) throw new OrderError('One of the items is no longer available.', 409);

        let optionValue: string | null = null;
        if (product.option_label) {
          const allowed = parseProductOptions(product.options);
          const match = allowed.find((o) => o.toLowerCase() === (w.option ?? '').toLowerCase());
          if (allowed.length > 0 && !match) {
            throw new OrderError(`Please choose a ${product.option_label.toLowerCase()} for ${product.name}.`);
          }
          optionValue = match ?? null;
        }

        const taken = (takenNow.get(product.id) ?? 0) + w.quantity;
        takenNow.set(product.id, taken);
        if (product.stock_limit != null) {
          const left = product.stock_limit - (sold.get(product.id) ?? 0);
          if (taken > left) {
            throw new OrderError(
              left > 0 ? `Only ${left} ${product.name} left.` : `${product.name} is sold out.`,
              409,
            );
          }
        }

        const unitPrice = Number(product.price);
        return {
          product_id: product.id,
          product_name: product.name,
          option_label: product.option_label,
          option_value: optionValue,
          quantity: w.quantity,
          unit_price: unitPrice,
          line_total: Math.round(unitPrice * w.quantity * 100) / 100,
        };
      });

      const total = Math.round(lines.reduce((sum, l) => sum + l.line_total, 0) * 100) / 100;

      let orderId = 0;
      let referenceCode = '';
      for (let attempt = 0; attempt < 5 && !orderId; attempt += 1) {
        referenceCode = generateReferenceCode();
        const { rows } = await tx.execute(
          `INSERT INTO campaign_orders (campaign_id, brother_name, buyer_chapter, email, phone, total_amount, notes, id_photo_path, status, reference_code)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
           ON CONFLICT (reference_code) DO NOTHING
           RETURNING id`,
          [campaign.id, buyerName, chapter, email, phone, total, notes, idPhotoPath, referenceCode],
        );
        orderId = Number(rows[0]?.id ?? 0);
      }
      if (!orderId) throw new Error('Could not allocate a reference code');

      for (const l of lines) {
        await tx.execute(
          `INSERT INTO campaign_order_items (order_id, product_id, product_name, option_value, quantity, unit_price, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [orderId, l.product_id, l.product_name, l.option_value, l.quantity, l.unit_price, l.line_total],
        );
      }

      return { orderId, referenceCode, total, lines };
    });

    const itemCount = result.lines.reduce((n, l) => n + l.quantity, 0);
    await logFundActivity('order', `New order ${result.referenceCode} for ${campaign.name}: ${buyerName}, ${itemCount} item(s)`);
    publishAdminRealtime('orders');
    revalidatePath('/');
    const paymentMethods = parsePaymentMethods(campaign.payment_methods);

    const emailed = await sendOrderConfirmationEmail({
      to: email,
      buyerName,
      chapter,
      campaignName: campaign.name,
      campaignUrl: `${siteUrl()}/#shop`,
      referenceCode: result.referenceCode,
      items: result.lines,
      total: result.total,
      paymentMethods,
    });

    return NextResponse.json({
      success: true,
      orderId: result.orderId,
      referenceCode: result.referenceCode,
      totalAmount: result.total,
      items: result.lines,
      paymentMethods,
      emailed,
    });
  } catch (error) {
    if (error instanceof OrderError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[api/campaigns/[slug]/orders] POST failed:', error);
    return NextResponse.json({ error: 'Could not place the order. Please try again.' }, { status: 500 });
  }
}
