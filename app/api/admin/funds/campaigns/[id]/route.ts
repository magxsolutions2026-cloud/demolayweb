import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { requireAdmin, forbidStandard, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { loadAdminCampaigns, parseCampaignBody, saveCampaign } from '@/lib/campaignAdmin';
import { execute, query, withTransaction } from '@/lib/db';
import { logFundActivity } from '@/lib/fundActivityLog';

async function readId(ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  await requireAdmin(request);
  const id = await readId(ctx);
  if (!id) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const [campaign] = await loadAdminCampaigns('WHERE c.id = ?', [id]);
  if (!campaign) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const [contributions, sales, unpaid, expenses] = await Promise.all([
    query(
      `SELECT id, title, amount, source_type, source_specify, source_date, description
       FROM fund_sources WHERE campaign_id = ? ORDER BY source_date DESC, id DESC`,
      [id],
    ),
    // Paid orders (paid, ready, claimed) per item and option: what the money came from.
    query<{ product_name: string; option_value: string | null; qty: number; amount: string; orders: number }>(
      `SELECT i.product_name, i.option_value, SUM(i.quantity)::int AS qty, SUM(i.line_total) AS amount,
              COUNT(DISTINCT o.id)::int AS orders
       FROM campaign_order_items i JOIN campaign_orders o ON o.id = i.order_id
       WHERE o.campaign_id = ? AND o.status IN ('paid', 'ready', 'claimed')
       GROUP BY i.product_name, i.option_value
       ORDER BY i.product_name, i.option_value`,
      [id],
    ),
    query<{ count: number; amount: string | null }>(
      `SELECT COUNT(*)::int AS count, SUM(total_amount) AS amount FROM campaign_orders WHERE campaign_id = ? AND status = 'pending'`,
      [id],
    ),
    query(
      `SELECT id, title, category, disbursement_date, amount, purpose
       FROM disbursements WHERE campaign_id = ? ORDER BY disbursement_date ASC, id ASC`,
      [id],
    ),
  ]);
  const paidOrders = await query<{ count: number }>(
    `SELECT COUNT(*)::int AS count FROM campaign_orders WHERE campaign_id = ? AND status IN ('paid', 'ready', 'claimed')`,
    [id],
  );

  return NextResponse.json({
    campaign,
    contributions,
    sales: sales.map((r) => ({ ...r, qty: Number(r.qty), amount: Number(r.amount ?? 0) })),
    paidOrderCount: Number(paidOrders[0]?.count ?? 0),
    unpaid: { count: Number(unpaid[0]?.count ?? 0), amount: Number(unpaid[0]?.amount ?? 0) },
    expenses,
  });
}

export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminSession(request);
  const id = await readId(ctx);
  if (!id) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const input = parseCampaignBody(await request.json());
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });

  try {
    await withTransaction((tx) => saveCampaign(tx, input, id));
  } catch (error) {
    if (error instanceof Error && error.message === 'NOT_FOUND') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    throw error;
  }
  await logFundActivity('campaign', `Updated fundraiser: ${input.name}`);
  await logActivity(request, admin, { action: 'update', entity: 'drive', entityId: id, summary: `Updated fundraiser: ${input.name}` });
  revalidatePath('/');
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminSession(request);
  const denied = forbidStandard(admin);
  if (denied) return denied;
  const id = await readId(ctx);
  if (!id) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const [{ total = 0 } = {}] = await query<{ total: number }>(
    'SELECT COUNT(*) AS total FROM campaign_orders WHERE campaign_id = ?',
    [id],
  );
  if (Number(total) > 0) {
    return NextResponse.json(
      { error: 'This fundraiser already has orders. Set its status to Completed instead of deleting it.' },
      { status: 409 },
    );
  }

  const prev = await query<{ name: string }>('SELECT name FROM campaigns WHERE id = ?', [id]);
  const { rowCount } = await execute('DELETE FROM campaigns WHERE id = ?', [id]);
  if (!rowCount) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await logFundActivity('campaign', `Removed fundraiser: ${prev[0]?.name ?? id}`);
  await logActivity(request, admin, { action: 'delete', entity: 'drive', entityId: id, summary: `Removed fundraiser: ${prev[0]?.name ?? id}` });
  revalidatePath('/');
  return NextResponse.json({ ok: true });
}
