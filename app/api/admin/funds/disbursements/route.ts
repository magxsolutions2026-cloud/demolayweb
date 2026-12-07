import { NextResponse } from 'next/server';
import { requireAdmin, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { logFundActivity } from '@/lib/fundActivityLog';
import { execute, query } from '@/lib/db';
import { parseAmount, parseDateOnly, sanitizeText, sanitizeTitle } from '@/lib/fundsValidation';

const CAT_MAX = 64;

function sanitizeCategory(v: unknown): string {
  return String(v ?? '')
    .trim()
    .slice(0, CAT_MAX);
}

/** Optional fundraiser link: null when empty, an error message when the id is bad or unknown. */
async function parseCampaignId(v: unknown): Promise<number | null | string> {
  if (v == null || v === '') return null;
  const cid = Number(v);
  if (!Number.isInteger(cid) || cid <= 0) return 'Invalid fundraiser';
  const found = await query('SELECT id FROM campaigns WHERE id = ?', [cid]);
  return found.length ? cid : 'Fundraiser not found';
}

export async function GET(request: Request) {
  await requireAdmin(request);
  const { searchParams } = new URL(request.url);
  const search = (searchParams.get('search') || '').trim().toLowerCase();
  const sort = searchParams.get('sort') === 'amount' ? 'amount' : 'date';
  const order = searchParams.get('order') === 'asc' ? 'ASC' : 'DESC';

  const rows = (await query(
    `SELECT d.id, d.title, d.amount, d.category, d.disbursement_date, d.purpose, d.campaign_id, c.name AS campaign_name
     FROM disbursements d
     LEFT JOIN campaigns c ON c.id = d.campaign_id
     ORDER BY ${sort === 'amount' ? 'd.amount' : 'd.disbursement_date'} ${order}, d.id DESC`,
  )) as Record<string, unknown>[];

  const filtered = search
    ? rows.filter((r) => {
        const t = String(r.title ?? '').toLowerCase();
        const p = String(r.purpose ?? '').toLowerCase();
        const c = String(r.category ?? '').toLowerCase();
        const f = String(r.campaign_name ?? '').toLowerCase();
        return t.includes(search) || p.includes(search) || c.includes(search) || f.includes(search);
      })
    : rows;

  return NextResponse.json({ disbursements: filtered });
}

export async function POST(request: Request) {
  const admin = await requireAdminSession(request);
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
  if (!disbursementDate) return NextResponse.json({ error: 'Valid date (YYYY-MM-DD) required' }, { status: 400 });

  const purpose = sanitizeText(body.purpose) || null;
  const campaignId = await parseCampaignId(body.campaign_id);
  if (typeof campaignId === 'string') return NextResponse.json({ error: campaignId }, { status: 400 });

  const { rows: inserted } = await execute(
    `INSERT INTO disbursements (title, amount, category, disbursement_date, purpose, campaign_id) VALUES (?, ?, ?, ?, ?, ?)
     RETURNING id`,
    [title, amount, category, disbursementDate, purpose, campaignId],
  );

  await logFundActivity('disbursement', `Added expense: ${title} (${amount})`);
  await logActivity(request, admin, { action: 'create', entity: 'disbursement', entityId: Number(inserted[0]?.id) || null, summary: `Added expense: ${title} (${amount})` });

  return NextResponse.json({ ok: true, id: Number(inserted[0]?.id ?? 0) });
}
