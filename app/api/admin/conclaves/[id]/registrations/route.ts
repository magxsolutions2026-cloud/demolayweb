import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { feeFor, insertRegistration, loadConclave, parseDelegates, REGISTRATION_KINDS, syncLedger, type RegistrationKind } from '@/lib/conclaves';
import { withTransaction } from '@/lib/db';
import { looksLikeEmail, sanitizeEmail, sanitizePhone, sanitizeText, sanitizeTitle } from '@/lib/fundsValidation';

/** Admin adds a registration (usually a walk-in at the venue); it can be marked paid right away. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminSession(request);
  const id = Number((await ctx.params).id);
  const conclave = Number.isInteger(id) && id > 0 ? await loadConclave({ id }) : null;
  if (!conclave) return NextResponse.json({ error: 'Conclave not found.' }, { status: 404 });

  const body = (await request.json()) as Record<string, unknown>;
  const kind: RegistrationKind = (REGISTRATION_KINDS as readonly string[]).includes(String(body.kind)) ? (body.kind as RegistrationKind) : 'walk_in';
  const chapter = sanitizeTitle(body.chapter_name);
  const contact = sanitizeTitle(body.contact_name);
  const email = sanitizeEmail(body.email) || null;
  if (!chapter) return NextResponse.json({ error: 'Enter the chapter.' }, { status: 400 });
  if (!contact) return NextResponse.json({ error: 'Enter the contact person.' }, { status: 400 });
  if (email && !looksLikeEmail(email)) return NextResponse.json({ error: 'Enter a valid email or leave it blank.' }, { status: 400 });
  const delegates = parseDelegates(body.delegates, feeFor(conclave, kind), true);
  if (typeof delegates === 'string') return NextResponse.json({ error: delegates }, { status: 400 });

  const paidNow = body.paid === true;
  const result = await withTransaction(async (tx) => {
    const reg = await insertRegistration(
      tx,
      conclave.id,
      { chapter_name: chapter, contact_name: contact, email, phone: sanitizePhone(body.phone) || null, kind, admin_note: sanitizeText(body.admin_note).slice(0, 1000) || null },
      delegates,
    );
    if (paidNow) {
      await tx.execute(`UPDATE conclave_registrations SET status = 'paid', paid_at = CURRENT_TIMESTAMP WHERE id = ?`, [reg.id]);
      await syncLedger(tx, reg.id);
    }
    return reg;
  });

  await logActivity(request, admin, {
    action: 'create',
    entity: 'conclave',
    entityId: conclave.id,
    summary: `${kind === 'walk_in' ? 'Walk-in' : 'Early bird'} registration ${result.referenceCode} for ${conclave.name}: ${chapter}, ${delegates.length} delegate(s)${paidNow ? ', paid' : ''}`,
  });
  publishAdminRealtime('orders');
  return NextResponse.json({ ok: true, ...result });
}
