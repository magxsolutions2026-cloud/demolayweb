import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { requireAdmin, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { execute, query } from '@/lib/db';
import { OrderError, parseOrderLines, placeCampaignOrder } from '@/lib/campaignOrders';
import { logFundActivity } from '@/lib/fundActivityLog';
import {
  looksLikeEmail,
  parseOrderStatus,
  sanitizeEmail,
  sanitizePhone,
  sanitizeText,
  sanitizeTitle,
} from '@/lib/fundsValidation';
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

/**
 * Admin records an order by hand (walk-in, chat, phone). Email is optional; the order can start as paid.
 * Body: { campaign_id, name, chapter?, email?, phone?, notes?, admin_note?, status?: 'pending'|'paid', items }
 */
export async function POST(request: Request) {
  const admin = await requireAdminSession(request);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const campaignId = Number(body.campaign_id);
  const [campaign] = Number.isInteger(campaignId)
    ? await query<{ id: number; name: string; campaign_type: string }>(
        'SELECT id, name, campaign_type FROM campaigns WHERE id = ? LIMIT 1',
        [campaignId],
      )
    : [];
  if (!campaign || campaign.campaign_type !== 'sale') {
    return NextResponse.json({ error: 'Choose a fundraiser that sells items.' }, { status: 404 });
  }

  const name = sanitizeTitle(body.name);
  const chapter = sanitizeTitle(body.chapter) || null;
  const email = sanitizeEmail(body.email);
  const phone = sanitizePhone(body.phone) || null;
  const notes = sanitizeText(body.notes).slice(0, 1000) || null;
  const adminNote = sanitizeText(body.admin_note).slice(0, 1000) || null;
  const status = body.status === 'paid' ? 'paid' : 'pending';

  if (!name) return NextResponse.json({ error: "Enter the buyer's name." }, { status: 400 });
  if (email && !looksLikeEmail(email)) return NextResponse.json({ error: 'That email address does not look right.' }, { status: 400 });

  try {
    const wanted = parseOrderLines(body.items, 500);
    const result = await placeCampaignOrder(
      campaign.id,
      { name, chapter, email: email || '', phone, notes, adminNote },
      wanted,
      status,
    );
    const itemCount = result.lines.reduce((n, l) => n + l.quantity, 0);
    await logFundActivity('order', `Admin added order ${result.referenceCode} for ${campaign.name}: ${name}, ${itemCount} item(s)`);
    await logActivity(request, admin, {
      action: 'create',
      entity: 'order',
      entityId: result.orderId,
      summary: `Added order ${result.referenceCode} for ${name} (${campaign.name})${status === 'paid' ? ', already paid' : ''}`,
    });
    publishAdminRealtime('orders');
    revalidatePath('/');
    return NextResponse.json({ ok: true, id: result.orderId, referenceCode: result.referenceCode, total: result.total });
  } catch (error) {
    if (error instanceof OrderError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('[api/admin/funds/orders] POST failed:', error);
    return NextResponse.json({ error: 'Could not save the order.' }, { status: 500 });
  }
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
  for (const row of rows.filter((r) => r.email).slice(0, EMAIL_CAP)) {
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
  const admin = await requireAdminSession(request);
  const body = (await request.json()) as Record<string, unknown>;

  const ids = (Array.isArray(body.ids) ? body.ids : [body.id])
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 500);
  if (ids.length === 0) return NextResponse.json({ error: 'No orders selected.' }, { status: 400 });

  const placeholders = ids.map(() => '?').join(', ');
  const message = typeof body.message === 'string' ? sanitizeText(body.message).slice(0, 2000) || null : null;
  // Reference codes for the activity log, e.g. "DM47-ABC12, DM47-XYZ34 and 3 more".
  const refRows = await query<{ id: number; reference_code: string | null }>(
    `SELECT id, reference_code FROM campaign_orders WHERE id IN (${placeholders})`,
    ids,
  );
  const refList = refRows.map((r) => r.reference_code ?? `#${r.id}`);
  const refs = refList.length > 4 ? `${refList.slice(0, 4).join(', ')} and ${refList.length - 4} more` : refList.join(', ');
  let changed = 0;
  let mail = { emailed: 0, failed: 0 };

  if (body.action === 'email') {
    if (!message) return NextResponse.json({ error: 'Write the update to send.' }, { status: 400 });
    mail = await emailBuyers(ids, 'update', message);
    await logFundActivity('order', `Emailed an update to ${mail.emailed} buyer(s)`);
    await logActivity(request, admin, { action: 'email', entity: 'order', entityId: ids.length === 1 ? ids[0] : null, summary: `Emailed an update to buyers of ${refs}` });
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
    await logFundActivity('order', `Marked ${rowCount} order(s) as ${status}`);    await logActivity(request, admin, {
      action: 'status',
      entity: 'order',
      entityId: ids.length === 1 ? ids[0] : null,
      summary: `Marked ${refs} as ${status}${body.notify === true && (status === 'paid' || status === 'ready') ? ' and emailed the buyer(s)' : ''}`,
    });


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
    await logActivity(request, admin, { action: 'update', entity: 'order', entityId: ids[0], summary: `${note ? 'Updated' : 'Cleared'} the admin note on ${refs}` });
  }

  publishAdminRealtime('orders');
  revalidatePath('/');
  return NextResponse.json({ ok: true, changed, ...mail });
}
