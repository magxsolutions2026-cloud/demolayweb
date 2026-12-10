import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { forbidStandard, requireAdmin, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { loadConclave, loadConclaves, loadRegistrations, parseConclaveBody, syncConclaveEvent } from '@/lib/conclaves';
import { execute, query, withTransaction } from '@/lib/db';
import { signedUrls } from '@/lib/storage';

async function readId(ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  await requireAdmin(request);
  const id = await readId(ctx);
  if (!id) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const conclave = (await loadConclaves()).find((c) => c.id === id);
  if (!conclave) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const registrations = await loadRegistrations(id);
  // Receipts live in the private bucket: hand admins links that expire in an hour.
  const links = await signedUrls(registrations.map((r) => r.payment_proof_path ?? '').filter(Boolean));
  return NextResponse.json({
    conclave,
    registrations: registrations.map(({ payment_proof_path, ...r }) => ({
      ...r,
      payment_proof_url: payment_proof_path ? links.get(payment_proof_path) ?? null : null,
    })),
  });
}

export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminSession(request);
  const id = await readId(ctx);
  if (!id) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  const input = parseConclaveBody(await request.json());
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });

  try {
    const rowCount = await withTransaction(async (tx) => {
      const res = await tx.execute(
      `UPDATE conclaves SET name = ?, slug = ?, level = ?, venue = ?, start_date = ?, end_date = ?, early_bird_fee = ?,
              early_bird_until = ?, walk_in_fee = ?, registration_open = ?, payment_methods = ?, notes = ?, image_urls = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        input.name,
        input.slug,
        input.level,
        input.venue,
        input.start_date,
        input.end_date,
        input.early_bird_fee,
        input.early_bird_until,
        input.walk_in_fee,
        input.registration_open,
        JSON.stringify(input.payment_methods),
        input.notes,
        JSON.stringify(input.image_urls),
        id,
      ],
      );
      if (res.rowCount > 0) await syncConclaveEvent(tx, id, input);
      return res.rowCount;
    });
    if (!rowCount) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (error) {
    if ((error as { code?: string })?.code === '23505') {
      return NextResponse.json({ error: 'Another conclave already uses that link. Change the link.' }, { status: 409 });
    }
    throw error;
  }
  revalidatePath('/');
  revalidatePath('/events');
  await logActivity(request, admin, { action: 'update', entity: 'conclave', entityId: id, summary: `Updated conclave: ${input.name}` });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminSession(request);
  const denied = forbidStandard(admin);
  if (denied) return denied;
  const id = await readId(ctx);
  if (!id) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const conclave = await loadConclave({ id });
  if (!conclave) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const [{ total = 0 } = {}] = await query<{ total: number }>('SELECT COUNT(*) AS total FROM conclave_registrations WHERE conclave_id = ?', [id]);
  if (Number(total) > 0) {
    return NextResponse.json({ error: 'This conclave has registrations, so it cannot be deleted. Close registration instead.' }, { status: 409 });
  }
  await execute('DELETE FROM conclaves WHERE id = ?', [id]);
  if (conclave.event_id) await execute('DELETE FROM events WHERE id = ?', [conclave.event_id]);
  revalidatePath('/');
  revalidatePath('/events');
  await logActivity(request, admin, { action: 'delete', entity: 'conclave', entityId: id, summary: `Removed conclave: ${conclave.name}` });
  return NextResponse.json({ ok: true });
}
