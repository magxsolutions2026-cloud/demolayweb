import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { requireAdmin, forbidStandard, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { query } from '@/lib/db';
import { cleanEmail, cleanLongText, cleanText, isValidEmail } from '@/lib/validation';
import {
  PetitionerApprovalMailError,
  sendPetitionerApprovalEmail,
  type PetitionerApprovalRecipient,
} from '@/lib/petitionerApprovalEmail';

type PetitionerStatus = 'Pending' | 'Approved' | 'Initiated' | 'Declined';

type PetitionerRow = PetitionerApprovalRecipient & {
  status: PetitionerStatus;
};

/** Pending -> Approved (petitioner) -> Initiated (Sir Knight). Declining was removed; petitions are deleted instead. */
function isPetitionerStatus(value: unknown): value is PetitionerStatus {
  return value === 'Pending' || value === 'Approved' || value === 'Initiated';
}

export async function GET(request: Request) {
  await requireAdmin(request);
  const rows = await query('SELECT * FROM petitioners ORDER BY submitted_at DESC');
  return NextResponse.json({ petitioners: rows });
}

/**
 * Add a member by hand as a petitioner (`Approved`) or Sir Knight (`Initiated`).
 * No consent email is sent. Email is optional for older members without one on file.
 */
export async function POST(request: Request) {
  const admin = await requireAdminSession(request);
  const body = await request.json().catch(() => ({}));
  const status = body.status === 'Initiated' ? 'Initiated' : body.status === 'Approved' ? 'Approved' : null;
  const name = cleanText(body.name, 255);
  const email = cleanEmail(body.email, 255);
  const ageRaw = body.age === '' || body.age == null ? null : Number(body.age);
  const yearRaw = body.degreeYear === '' || body.degreeYear == null ? null : Number(body.degreeYear);
  const maxYear = new Date().getFullYear() + 1;

  if (!status) return NextResponse.json({ error: 'Choose Petitioner or Sir Knight.' }, { status: 400 });
  if (!name) return NextResponse.json({ error: 'Name is required.' }, { status: 400 });
  if (email && !isValidEmail(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  if (ageRaw !== null && (!Number.isInteger(ageRaw) || ageRaw < 1 || ageRaw > 120)) {
    return NextResponse.json({ error: 'Enter a valid age.' }, { status: 400 });
  }
  if (yearRaw !== null && (!Number.isInteger(yearRaw) || yearRaw < 1919 || yearRaw > maxYear)) {
    return NextResponse.json({ error: `Enter a year from 1919 to ${maxYear}.` }, { status: 400 });
  }

  const rows = await query<{ id: number }>(
    `INSERT INTO petitioners (name, age, email, phone, address, school, reason, status, degree_year)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    [
      name,
      ageRaw,
      email,
      cleanText(body.phone, 80),
      cleanLongText(body.address, 500),
      cleanText(body.school, 255),
      cleanLongText(body.reason, 2000) || 'Added by an admin.',
      status,
      status === 'Initiated' ? yearRaw ?? new Date().getFullYear() : null,
    ],
  );
  publishAdminRealtime('petitioners');
  await logActivity(request, admin, {
    action: 'create',
    entity: 'petition',
    entityId: rows[0]?.id ?? null,
    summary: `Added ${name} as ${status === 'Initiated' ? 'a Sir Knight' : 'a petitioner'}`,
  });
  return NextResponse.json({ success: true, id: rows[0]?.id ?? null });
}

export async function PUT(request: Request) {
  try {
    const admin = await requireAdminSession(request);
    const { id, status } = await request.json();
    const petitionerId = Number(id);

    if (!Number.isInteger(petitionerId) || petitionerId < 1 || !isPetitionerStatus(status)) {
      return NextResponse.json({ error: 'invalid input' }, { status: 400 });
    }

    const currentRows = await query<PetitionerRow>('SELECT * FROM petitioners WHERE id = ? LIMIT 1', [petitionerId]);
    const petitioner = currentRows[0];

    if (!petitioner) {
      return NextResponse.json({ error: 'Petitioner not found.' }, { status: 404 });
    }

    const shouldSendApprovalEmail = status === 'Approved' && petitioner.status === 'Pending';
    if (shouldSendApprovalEmail) {
      await sendPetitionerApprovalEmail(petitioner);
    }

    if (status === 'Initiated') {
      // Default the degree year to this year (Manila time); keep one that was already set.
      await query(
        `UPDATE petitioners SET status = ?,
           degree_year = COALESCE(degree_year, EXTRACT(YEAR FROM (now() AT TIME ZONE 'Asia/Manila'))::smallint)
         WHERE id = ?`,
        [status, petitionerId],
      );
    } else {
      await query('UPDATE petitioners SET status = ? WHERE id = ?', [status, petitionerId]);
    }
    publishAdminRealtime('petitioners');
    const STATUS_WORDS: Record<string, string> = { Approved: 'Approved petition of', Initiated: 'Marked as Sir Knight:', Pending: 'Moved back to pending:' };
    await logActivity(request, admin, {
      action: 'status',
      entity: 'petition',
      entityId: petitionerId,
      summary: `${STATUS_WORDS[status] ?? `Set ${status}:`} ${petitioner.name}${shouldSendApprovalEmail ? ' (consent email sent)' : ''}`,
    });
    const updated = await query<PetitionerRow>('SELECT * FROM petitioners WHERE id = ? LIMIT 1', [petitionerId]);

    return NextResponse.json({
      updated: Array.isArray(updated) ? updated[0] : null,
      mailSent: shouldSendApprovalEmail,
    });
  } catch (error) {
    if (error instanceof Response) return error;

    console.error('Failed to update petitioner status', error);

    const message =
      error instanceof PetitionerApprovalMailError ? error.message : 'Could not update petitioner status.';

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Set a member's DeMolay Degree year: body `{ id, degreeYear }` (`null` clears it). */
export async function PATCH(request: Request) {
  const admin = await requireAdminSession(request);
  const body = await request.json().catch(() => ({}));
  const petitionerId = Number(body.id);
  const raw = body.degreeYear;
  const degreeYear = raw === null || raw === '' ? null : Number(raw);
  const maxYear = new Date().getFullYear() + 1;

  if (!Number.isInteger(petitionerId) || petitionerId < 1) {
    return NextResponse.json({ error: 'invalid input' }, { status: 400 });
  }
  if (degreeYear !== null && (!Number.isInteger(degreeYear) || degreeYear < 1919 || degreeYear > maxYear)) {
    return NextResponse.json({ error: `Enter a year from 1919 to ${maxYear}.` }, { status: 400 });
  }

  const updated = await query('UPDATE petitioners SET degree_year = ? WHERE id = ? RETURNING *', [degreeYear, petitionerId]);
  if (!updated[0]) return NextResponse.json({ error: 'Petitioner not found.' }, { status: 404 });
  publishAdminRealtime('petitioners');
  const row = updated[0] as { name?: string };
  await logActivity(request, admin, {
    action: 'update',
    entity: 'petition',
    entityId: petitionerId,
    summary: `Set DeMolay Degree Year of ${row.name ?? `#${petitionerId}`} to ${degreeYear ?? 'none'}`,
  });
  return NextResponse.json({ updated: updated[0] });
}

/** Permanently delete one or more petitions: body `{ ids: number[] }`. */
export async function DELETE(request: Request) {
  const admin = await requireAdminSession(request);
  const denied = forbidStandard(admin);
  if (denied) return denied;
  const body = await request.json().catch(() => ({}));
  const ids: number[] = Array.isArray(body.ids)
    ? [...new Set<number>(body.ids.map(Number).filter((n: number) => Number.isInteger(n) && n > 0))].slice(0, 500)
    : [];
  if (!ids.length) return NextResponse.json({ error: 'No petitions selected.' }, { status: 400 });

  const doomed = await query<{ id: number; name: string }>(
    `SELECT id, name FROM petitioners WHERE id IN (${ids.map(() => '?').join(', ')})`,
    ids,
  );
  for (const id of ids) {
    await query('DELETE FROM petitioners WHERE id = ?', [id]);
  }
  publishAdminRealtime('petitioners');
  for (const row of doomed) {
    await logActivity(request, admin, { action: 'delete', entity: 'petition', entityId: row.id, summary: `Deleted the record of ${row.name}` });
  }
  return NextResponse.json({ success: true, deleted: ids.length });
}
