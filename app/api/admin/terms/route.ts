import { NextResponse } from 'next/server';
import { requireAdmin, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { withTransaction } from '@/lib/db';
import { sortOfficersByRank } from '@/lib/officerRank';
import { listOfficersOrderedByName } from '@/lib/officersDb';
import { lastTurnover, listTermSummaries } from '@/lib/termReport';
import { cleanBoolean, cleanNumber, cleanText } from '@/lib/validation';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  await requireAdmin(request);
  try {
    const [terms, suggestedOpening] = await Promise.all([listTermSummaries(), lastTurnover()]);
    return NextResponse.json({ terms, suggestedOpening });
  } catch (error) {
    console.error('[terms] list failed', error);
    return NextResponse.json({ error: 'Could not load terms. Has db-migration-officer-terms.sql been applied?' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const admin = await requireAdminSession(request);
  const body = await request.json().catch(() => ({}));
  const title = cleanText(body.title, 255);
  const start = cleanText(body.start_date, 10);
  const end = cleanText(body.end_date, 10);
  const opening = Math.max(0, cleanNumber(body.opening_balance, 0));
  const copyOfficers = cleanBoolean(body.copy_officers);

  if (!title) return NextResponse.json({ error: 'A term name is required.' }, { status: 400 });
  if (!DATE_RE.test(start) || !DATE_RE.test(end)) return NextResponse.json({ error: 'Start and end dates are required.' }, { status: 400 });
  if (end < start) return NextResponse.json({ error: 'The end date must be after the start date.' }, { status: 400 });

  const officers = copyOfficers ? sortOfficersByRank(await listOfficersOrderedByName()) : [];

  const id = await withTransaction(async (tx) => {
    const { rows } = await tx.execute(
      'INSERT INTO officer_terms (title, start_date, end_date, opening_balance) VALUES (?, ?, ?, ?) RETURNING id',
      [title, start, end, opening],
    );
    const termId = Number(rows[0]?.id);
    for (const [index, officer] of officers.entries()) {
      await tx.execute(
        'INSERT INTO term_officers (term_id, name, position, photo_url, sort_order) VALUES (?, ?, ?, ?, ?)',
        [termId, officer.name, officer.position, officer.photo_url || null, index],
      );
    }
    return termId;
  });

  await logActivity(request, admin, { action: 'create', entity: 'term', entityId: Number(id) || null, summary: `Created term report “${title}” (${start} to ${end})` });
  return NextResponse.json({ success: true, id });
}
