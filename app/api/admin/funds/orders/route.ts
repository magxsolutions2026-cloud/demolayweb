import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { requireAdmin } from '@/lib/auth';
import { execute, query } from '@/lib/db';
import { logFundActivity } from '@/lib/fundActivityLog';
import { parseOrderStatus, sanitizeText } from '@/lib/fundsValidation';
import { sendOrderUpdateEmail, type OrderUpdateKind } from '@/lib/orderEmail';
import { signedUrls } from '@/lib/storage';

type OrderRow = Record<string, unknown> & { id: number };
type ItemRow = {
  id: number;
  order_id: number;
  product_id: number;
  product_name: string;
  option_label: string | null;
  option_value: string | null;
  quantity: number;
  unit_price: string;
  line_total: string;
};

export async function GET(request: Request) {
  await requireAdmin(request);

  const orders = await query<OrderRow>(
    `SELECT o.id, o.campaign_id, c.name AS campaign_name, c.slug AS campaign_slug, o.reference_code, o.status,
            o.brother_name, o.buyer_chapter, o.email, o.phone, o.total_amount, o.notes, o.admin_note, o.id_photo_path,
            o.payment_ref, o.payment_proof_path, o.payment_submitted_at,
            o.created_at, o.paid_at, o.ready_at, o.claimed_at, o.updated_at
     FROM campaign_orders o
     INNER JOIN campaigns c ON c.id = o.campaign_id
     ORDER BY o.created_at DESC, o.id DESC`,
  );

  const items = await query<ItemRow>(
    `SELECT i.id, i.order_id, i.product_id, i.product_name, p.option_label, i.option_value, i.quantity, i.unit_price, i.line_total
     FROM campaign_order_items i
     LEFT JOIN campaign_products p ON p.id = i.product_id
     ORDER BY i.id ASC`,
  );
  const byOrder = new Map<number, ItemRow[]>();
  for (const item of items) {
    const list = byOrder.get(Number(item.order_id)) ?? [];
    list.push({
      ...item,
      quantity: Number(item.quantity),
      unit_price: item.unit_price,
      line_total: item.line_total,
    });
    byOrder.set(Number(item.order_id), list);
  }

  // ID photos and receipts live in a private bucket: hand admins links that expire in an hour.
  const links = await signedUrls(
    orders.flatMap((o) => [o.id_photo_path, o.payment_proof_path]).map((p) => String(p ?? '')).filter(Boolean),
  );

  return NextResponse.json({
    orders: orders.map(({ id_photo_path, payment_proof_path, ...o }) => ({
      ...o,
      has_id_photo: !!id_photo_path,
      id_photo_url: id_photo_path ? links.get(String(id_photo_path)) ?? null : null,
      has_payment_proof: !!payment_proof_path,
      payment_proof_url: payment_proof_path ? links.get(String(payment_proof_path)) ?? null : null,
      total_amount: Number(o.total_amount ?? 0),
      items: (byOrder.get(Number(o.id)) ?? []).map((i) => ({
        ...i,
        unit_price: Number(i.unit_price),
        line_total: Number(i.line_total),
      })),
    })),
  });
}

const EMAIL_CAP = 200;

/** Emails each order's buyer, one at a time. Returns how many were sent / failed. */
async function emailBuyers(ids: number[], kind: OrderUpdateKind, message: string | null) {
  const rows = await query<{ email: string; brother_name: string; reference_code: string | null; id: number; campaign_name: string }>(
    `SELECT o.id, o.email, o.brother_name, o.reference_code, c.name AS campaign_name
     FROM campaign_orders o JOIN campaigns c ON c.id = o.campaign_id
     WHERE o.id IN (${ids.map(() => '?').join(', ')})`,
    ids,
  );
  let emailed = 0;
  let failed = 0;
  for (const row of rows.slice(0, EMAIL_CAP)) {
    const sent = await sendOrderUpdateEmail({
      to: row.email,
      buyerName: row.brother_name,
      referenceCode: row.reference_code ?? `#${row.id}`,
      campaignName: row.campaign_name,
      kind,
      message,
    });
    if (sent) emailed += 1;
    else failed += 1;
  }
  return { emailed, failed };
}

/**
 * Change status (one or many orders), save the admin note, or email buyers an update.
 * Body: { ids | id, status?, admin_note?, notify?: boolean, message?: string, action?: 'email' }
 */
export async function PATCH(request: Request) {
  await requireAdmin(request);
  const body = (await request.json()) as Record<string, unknown>;

  const ids = (Array.isArray(body.ids) ? body.ids : [body.id])
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 500);
  if (ids.length === 0) return NextResponse.json({ error: 'No orders selected.' }, { status: 400 });

  const placeholders = ids.map(() => '?').join(', ');
  const message = typeof body.message === 'string' ? sanitizeText(body.message).slice(0, 2000) || null : null;
  let changed = 0;
  let mail = { emailed: 0, failed: 0 };

  if (body.action === 'email') {
    if (!message) return NextResponse.json({ error: 'Write the update to send.' }, { status: 400 });
    mail = await emailBuyers(ids, 'update', message);
    await logFundActivity('order', `Emailed an update to ${mail.emailed} buyer(s)`);
    return NextResponse.json({ ok: true, changed: 0, ...mail });
  }

  if (body.status !== undefined) {
    const status = parseOrderStatus(body.status);
    if (!status) return NextResponse.json({ error: 'Unknown status.' }, { status: 400 });

    // Each step stamps its time; moving back clears the later steps.
    const { rowCount } = await execute(
      `UPDATE campaign_orders
       SET status = ?,
           paid_at = CASE WHEN ? IN ('paid', 'ready', 'claimed') THEN COALESCE(paid_at, CURRENT_TIMESTAMP)
                          WHEN ? = 'pending' THEN NULL ELSE paid_at END,
           ready_at = CASE WHEN ? IN ('ready', 'claimed') THEN COALESCE(ready_at, CURRENT_TIMESTAMP)
                           WHEN ? IN ('pending', 'paid') THEN NULL ELSE ready_at END,
           claimed_at = CASE WHEN ? = 'claimed' THEN COALESCE(claimed_at, CURRENT_TIMESTAMP)
                             WHEN ? IN ('pending', 'paid', 'ready') THEN NULL ELSE claimed_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id IN (${placeholders})`,
      [status, status, status, status, status, status, status, ...ids],
    );
    changed = rowCount;
    await logFundActivity('order', `Marked ${rowCount} order(s) as ${status}`);

    if (body.notify === true && (status === 'paid' || status === 'ready')) {
      mail = await emailBuyers(ids, status, message);
    }
  }

  if (typeof body.admin_note === 'string' && ids.length === 1) {
    const note = sanitizeText(body.admin_note).slice(0, 1000) || null;
    const { rowCount } = await execute(
      'UPDATE campaign_orders SET admin_note = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [note, ids[0]],
    );
    changed = Math.max(changed, rowCount);
  }

  publishAdminRealtime('orders');
  revalidatePath('/');
  return NextResponse.json({ ok: true, changed, ...mail });
}
