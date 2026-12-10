import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { forbidStandard, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import {
  feeFor,
  loadConclave,
  parseDelegates,
  REGISTRATION_KINDS,
  REGISTRATION_STATUSES,
  replaceDelegates,
  syncLedger,
  type RegistrationKind,
  type RegistrationStatus,
} from '@/lib/conclaves';
import { execute, query, withTransaction } from '@/lib/db';
import { looksLikeEmail, sanitizeEmail, sanitizePhone, sanitizeText, sanitizeTitle } from '@/lib/fundsValidation';
import { sendConclaveEmail } from '@/lib/orderEmail';

type RegRow = {
  id: number;
  conclave_id: number;
  reference_code: string;
  chapter_name: string;
  contact_name: string;
  email: string | null;
  status: RegistrationStatus;
  conclave_name: string;
};

async function loadReg(ctx: { params: Promise<{ regId: string }> }) {
  const id = Number((await ctx.params).regId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const [row] = await query<RegRow>(
    `SELECT r.id, r.conclave_id, r.reference_code, r.chapter_name, r.contact_name, r.email, r.status, c.name AS conclave_name
     FROM conclave_registrations r JOIN conclaves c ON c.id = r.conclave_id WHERE r.id = ?`,
    [id],
  );
  return row ?? null;
}

/**
 * One endpoint for the registration's actions:
 *  - { action: 'status', status }            mark paid / pending / cancelled (keeps the Funds ledger in step)
 *  - { action: 'edit', ...fields, delegates } change details and the delegate list
 *  - { action: 'checkin', delegate_id, checked_in }
 */
export async function PATCH(request: Request, ctx: { params: Promise<{ regId: string }> }) {
  const admin = await requireAdminSession(request);
  const reg = await loadReg(ctx);
  if (!reg) return NextResponse.json({ error: 'Registration not found.' }, { status: 404 });
  const body = (await request.json()) as Record<string, unknown>;

  if (body.action === 'status') {
    const status = (REGISTRATION_STATUSES as readonly string[]).includes(String(body.status)) ? (body.status as RegistrationStatus) : null;
    if (!status) return NextResponse.json({ error: 'Unknown status.' }, { status: 400 });
    if (status === reg.status) return NextResponse.json({ ok: true });
    await withTransaction(async (tx) => {
      await tx.execute(
        `UPDATE conclave_registrations
         SET status = ?, paid_at = CASE WHEN ? = 'paid' THEN CURRENT_TIMESTAMP ELSE NULL END, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [status, status, reg.id],
      );
      await syncLedger(tx, reg.id);
    });
    let emailed = false;
    if (status === 'paid' && reg.email) {
      emailed = await sendConclaveEmail({
        to: reg.email,
        name: reg.contact_name,
        conclaveName: reg.conclave_name,
        referenceCode: reg.reference_code,
        kind: 'paid',
      });
    }
    await logActivity(request, admin, {
      action: 'status',
      entity: 'conclave',
      entityId: reg.conclave_id,
      summary: `Conclave registration ${reg.reference_code} (${reg.chapter_name}) marked ${status}`,
    });
    publishAdminRealtime('orders');
    return NextResponse.json({ ok: true, emailed });
  }

  if (body.action === 'checkin') {
    const delegateId = Number(body.delegate_id);
    const { rowCount } = await execute(
      `UPDATE conclave_delegates SET checked_in_at = ${body.checked_in ? 'CURRENT_TIMESTAMP' : 'NULL'}
       WHERE id = ? AND registration_id = ?`,
      [delegateId, reg.id],
    );
    if (!rowCount) return NextResponse.json({ error: 'Delegate not found.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'edit') {
    const conclave = await loadConclave({ id: reg.conclave_id });
    if (!conclave) return NextResponse.json({ error: 'Conclave not found.' }, { status: 404 });
    const kind: RegistrationKind = (REGISTRATION_KINDS as readonly string[]).includes(String(body.kind)) ? (body.kind as RegistrationKind) : 'walk_in';
    const chapter = sanitizeTitle(body.chapter_name);
    const contact = sanitizeTitle(body.contact_name);
    const email = sanitizeEmail(body.email) || null;
    if (!chapter) return NextResponse.json({ error: 'Enter the chapter.' }, { status: 400 });
    if (!contact) return NextResponse.json({ error: 'Enter the contact person.' }, { status: 400 });
    if (email && !looksLikeEmail(email)) return NextResponse.json({ error: 'Enter a valid email or leave it blank.' }, { status: 400 });
    const delegates = parseDelegates(body.delegates, feeFor(conclave, kind), true);
    if (typeof delegates === 'string') return NextResponse.json({ error: delegates }, { status: 400 });

    await withTransaction(async (tx) => {
      await tx.execute(
        `UPDATE conclave_registrations SET chapter_name = ?, contact_name = ?, email = ?, phone = ?, kind = ?, admin_note = ?,
                updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [chapter, contact, email, sanitizePhone(body.phone) || null, kind, sanitizeText(body.admin_note).slice(0, 1000) || null, reg.id],
      );
      await replaceDelegates(tx, reg.id, delegates);
      await syncLedger(tx, reg.id);
    });
    await logActivity(request, admin, {
      action: 'update',
      entity: 'conclave',
      entityId: reg.conclave_id,
      summary: `Edited conclave registration ${reg.reference_code} (${chapter})`,
    });
    publishAdminRealtime('orders');
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
}

export async function DELETE(request: Request, ctx: { params: Promise<{ regId: string }> }) {
  const admin = await requireAdminSession(request);
  const denied = forbidStandard(admin);
  if (denied) return denied;
  const reg = await loadReg(ctx);
  if (!reg) return NextResponse.json({ error: 'Registration not found.' }, { status: 404 });

  await withTransaction(async (tx) => {
    // Take any ledger income out first, then the registration (delegates cascade).
    await tx.execute(`UPDATE conclave_registrations SET status = 'cancelled' WHERE id = ?`, [reg.id]);
    await syncLedger(tx, reg.id);
    await tx.execute('DELETE FROM conclave_registrations WHERE id = ?', [reg.id]);
  });
  await logActivity(request, admin, {
    action: 'delete',
    entity: 'conclave',
    entityId: reg.conclave_id,
    summary: `Deleted conclave registration ${reg.reference_code} (${reg.chapter_name})`,
  });
  publishAdminRealtime('orders');
  return NextResponse.json({ ok: true });
}
