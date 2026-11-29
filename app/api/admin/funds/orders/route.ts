import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { requireAdmin } from '@/lib/auth';
import { execute, query } from '@/lib/db';
import { logFundActivity } from '@/lib/fundActivityLog';
import { parseOrderStatus, sanitizeText } from '@/lib/fundsValidation';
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
            o.created_at, o.paid_at, o.claimed_at, o.updated_at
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

  // ID photos live in a private bucket: hand admins links that expire in an hour.
  const idLinks = await signedUrls(orders.map((o) => String(o.id_photo_path ?? '')).filter(Boolean));

  return NextResponse.json({
    orders: orders.map(({ id_photo_path, ...o }) => ({
      ...o,
      has_id_photo: !!id_photo_path,
      id_photo_url: id_photo_path ? idLinks.get(String(id_photo_path)) ?? null : null,
      total_amount: Number(o.total_amount ?? 0),
      items: (byOrder.get(Number(o.id)) ?? []).map((i) => ({
        ...i,
        unit_price: Number(i.unit_price),
        line_total: Number(i.line_total),
      })),
    })),
  });
}

/** Change status (one or many orders) and/or the admin note. */
export async function PATCH(request: Request) {
  await requireAdmin(request);
  const body = (await request.json()) as Record<string, unknown>;

  const ids = (Array.isArray(body.ids) ? body.ids : [body.id])
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 500);
  if (ids.length === 0) return NextResponse.json({ error: 'No orders selected.' }, { status: 400 });

  const placeholders = ids.map(() => '?').join(', ');
  let changed = 0;

  if (body.status !== undefined) {
    const status = parseOrderStatus(body.status);
    if (!status) return NextResponse.json({ error: 'Unknown status.' }, { status: 400 });

    const { rowCount } = await execute(
      `UPDATE campaign_orders
       SET status = ?,
           paid_at = CASE WHEN ? IN ('paid', 'claimed') THEN COALESCE(paid_at, CURRENT_TIMESTAMP)
                          WHEN ? = 'pending' THEN NULL ELSE paid_at END,
           claimed_at = CASE WHEN ? = 'claimed' THEN COALESCE(claimed_at, CURRENT_TIMESTAMP)
                             WHEN ? IN ('pending', 'paid') THEN NULL ELSE claimed_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id IN (${placeholders})`,
      [status, status, status, status, status, ...ids],
    );
    changed = rowCount;
    await logFundActivity('order', `Marked ${rowCount} order(s) as ${status}`);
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
  return NextResponse.json({ ok: true, changed });
}
