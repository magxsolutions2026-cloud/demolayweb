import { NextResponse } from 'next/server';
import { requireAdmin, forbidStandard, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { query, withTransaction } from '@/lib/db';
import { getTermReport, getTermRow, termFinances, termLedger } from '@/lib/termReport';
import { cleanBoolean, cleanLongText, cleanNumber, cleanText } from '@/lib/validation';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type Params = { params: Promise<{ id: string }> };

async function termId(context: Params) {
  const id = Number((await context.params).id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(request: Request, context: Params) {
  await requireAdmin(request);
  const id = await termId(context);
  const report = id ? await getTermReport(id) : null;
  if (!report) return NextResponse.json({ error: 'Term not found.' }, { status: 404 });
  // ?detail=1 adds the itemized ledger rows for the detailed printed report.
  if (new URL(request.url).searchParams.get('detail') === '1') {
    return NextResponse.json({ report, ledger: await termLedger(report) });
  }
  return NextResponse.json({ report });
}

type OfficerInput = { name?: unknown; position?: unknown; photo_url?: unknown; is_outstanding?: unknown; citation?: unknown };

/**
 * Update a term. Accepts any of: title, start_date, end_date, opening_balance, highlights,
 * officers (full roster, replaces the old one), and action 'close' (with turnover_amount, turnover_note) or 'reopen'.
 */
export async function PATCH(request: Request, context: Params) {
  const admin = await requireAdminSession(request);
  const id = await termId(context);
  const term = id ? await getTermRow(id) : null;
  if (!id || !term) return NextResponse.json({ error: 'Term not found.' }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const title = body.title !== undefined ? cleanText(body.title, 255) : term.title;
  const start = body.start_date !== undefined ? cleanText(body.start_date, 10) : term.start_date;
  const end = body.end_date !== undefined ? cleanText(body.end_date, 10) : term.end_date;
  const opening = body.opening_balance !== undefined ? Math.max(0, cleanNumber(body.opening_balance, 0)) : term.opening_balance;
  const highlights = body.highlights !== undefined ? cleanLongText(body.highlights, 5000) : term.highlights;

  if (!title) return NextResponse.json({ error: 'A term name is required.' }, { status: 400 });
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || end < start) {
    return NextResponse.json({ error: 'Check the start and end dates.' }, { status: 400 });
  }

  let status = term.status;
  let turnover = term.turnover_amount;
  let turnoverNote = term.turnover_note;
  let closedAt: Date | string | null = term.closed_at;
  if (body.action === 'close') {
    const finances = await termFinances({ start_date: start, end_date: end, opening_balance: opening });
    turnover = body.turnover_amount === undefined || body.turnover_amount === '' ? finances.ending : cleanNumber(body.turnover_amount, finances.ending);
    if (turnover < 0) return NextResponse.json({ error: 'Turnover cannot be negative.' }, { status: 400 });
    turnoverNote = cleanLongText(body.turnover_note, 1000) || null;
    status = 'closed';
    closedAt = new Date();
  } else if (body.action === 'reopen') {
    status = 'open';
    closedAt = null;
  }

  const officers: OfficerInput[] | null = Array.isArray(body.officers) ? body.officers.slice(0, 100) : null;

  await withTransaction(async (tx) => {
    await tx.execute(
      `UPDATE officer_terms SET title = ?, start_date = ?, end_date = ?, opening_balance = ?, highlights = ?,
         status = ?, turnover_amount = ?, turnover_note = ?, closed_at = ?, updated_at = NOW() WHERE id = ?`,
      [title, start, end, opening, highlights || null, status, turnover, turnoverNote, closedAt, id],
    );
    if (officers) {
      await tx.execute('DELETE FROM term_officers WHERE term_id = ?', [id]);
      for (const [index, o] of officers.entries()) {
        const name = cleanText(o.name, 255);
        const position = cleanText(o.position, 255);
        if (!name || !position) continue;
        await tx.execute(
          'INSERT INTO term_officers (term_id, name, position, photo_url, is_outstanding, citation, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [id, name, position, cleanText(o.photo_url, 512) || null, cleanBoolean(o.is_outstanding), cleanLongText(o.citation, 1000) || null, index],
        );
      }
    }
  });

  await logActivity(request, admin, {
    action: body.action === 'close' || body.action === 'reopen' ? 'status' : 'update',
    entity: 'term',
    entityId: id,
    summary: body.action === 'close' ? `Closed term “${title}”` : body.action === 'reopen' ? `Reopened term “${title}”` : `Edited term “${title}”`,
  });
  return NextResponse.json({ success: true, report: await getTermReport(id) });
}

export async function DELETE(request: Request, context: Params) {
  const admin = await requireAdminSession(request);
  const denied = forbidStandard(admin);
  if (denied) return denied;
  const id = await termId(context);
  if (!id) return NextResponse.json({ error: 'Term not found.' }, { status: 404 });
  const [prior] = await query<{ title: string }>('SELECT title FROM officer_terms WHERE id = ?', [id]);
  await query('DELETE FROM officer_terms WHERE id = ?', [id]);
  await logActivity(request, admin, { action: 'delete', entity: 'term', entityId: id, summary: `Deleted term report “${prior?.title ?? `#${id}`}”` });
  return NextResponse.json({ success: true });
}
