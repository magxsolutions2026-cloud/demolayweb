import { NextResponse } from 'next/server';
import { forbidStandard, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { logFundActivity } from '@/lib/fundActivityLog';
import { execute, query } from '@/lib/db';
import { parseAmount, parseDateOnly, sanitizeText, sanitizeTitle } from '@/lib/fundsValidation';

function sanitizeCategory(v: unknown): string {
  return String(v ?? '')
    .trim()
    .slice(0, 64);
}

/** Optional fundraiser link: null when empty, an error message when the id is bad or unknown. */
async function parseCampaignId(v: unknown): Promise<number | null | string> {
  if (v == null || v === '') return null;
  const cid = Number(v);
  if (!Number.isInteger(cid) || cid <= 0) return 'Invalid fundraiser';
  const found = await query('SELECT id FROM campaigns WHERE id = ?', [cid]);
  return found.length ? cid : 'Fundraiser not found';
}

export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminSession(request);
  const { id: idStr } = await ctx.params;
  const id = Number(idStr);
  if (!Number.isFinite(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const body = await request.json();
  const title = sanitizeTitle(body.title);
  if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 });

  const amount = parseAmount(body.amount);
  if (amount === null || amount === 0) {
    return NextResponse.json({ error: 'Valid positive amount required' }, { status: 400 });
  }

  const category = sanitizeCategory(body.category);
  if (!category) return NextResponse.json({ error: 'Category is required' }, { status: 400 });

  const disbursementDate = parseDateOnly(body.disbursement_date);
  if (!disbursementDate) return NextResponse.json({ error: 'Valid date required' }, { status: 400 });

  const purpose = sanitizeText(body.purpose) || null;
  const campaignId = await parseCampaignId(body.campaign_id);
  if (typeof campaignId === 'string') return NextResponse.json({ error: campaignId }, { status: 400 });

  const { rowCount } = await execute(
    `UPDATE disbursements SET title=?, amount=?, category=?, disbursement_date=?, purpose=?, campaign_id=? WHERE id=?`,
    [title, amount, category, disbursementDate, purpose, campaignId, id],
  );
  if (!rowCount) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await logFundActivity('disbursement', `Updated expense: ${title}`);
  await logActivity(request, admin, { action: 'update', entity: 'disbursement', entityId: id, summary: `Updated expense: ${title}` });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminSession(request);
  const denied = forbidStandard(admin);
  if (denied) return denied;
  const { id: idStr } = await ctx.params;
  const id = Number(idStr);
  if (!Number.isFinite(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const prev = await query('SELECT title FROM disbursements WHERE id = ?', [id]);
  const { rowCount: del } = await execute('DELETE FROM disbursements WHERE id = ?', [id]);
  if (!del) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const title = Array.isArray(prev) && prev[0] ? String((prev[0] as { title: string }).title) : String(id);
  await logFundActivity('disbursement', `Removed expense: ${title}`);
  await logActivity(request, admin, { action: 'delete', entity: 'disbursement', entityId: id, summary: `Removed expense: ${title}` });
  return NextResponse.json({ ok: true });
}
