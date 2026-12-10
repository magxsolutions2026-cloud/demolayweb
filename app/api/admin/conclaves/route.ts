import { NextResponse } from 'next/server';
import { requireAdmin, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { revalidatePath } from 'next/cache';
import { loadConclaves, parseConclaveBody, syncConclaveEvent } from '@/lib/conclaves';
import { withTransaction } from '@/lib/db';

export async function GET(request: Request) {
  await requireAdmin(request);
  return NextResponse.json({ conclaves: await loadConclaves() });
}

export async function POST(request: Request) {
  const admin = await requireAdminSession(request);
  const input = parseConclaveBody(await request.json());
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });

  try {
    const id = await withTransaction(async (tx) => {
      const { rows } = await tx.execute(
      `INSERT INTO conclaves (name, slug, level, venue, start_date, end_date, early_bird_fee, early_bird_until, walk_in_fee,
                              registration_open, payment_methods, notes, image_urls)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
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
      ],
      );
      const newId = Number(rows[0]?.id);
      await syncConclaveEvent(tx, newId, input);
      return newId;
    });
    revalidatePath('/');
    revalidatePath('/events');
    await logActivity(request, admin, { action: 'create', entity: 'conclave', entityId: id, summary: `Created conclave: ${input.name}` });
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    if ((error as { code?: string })?.code === '23505') {
      return NextResponse.json({ error: 'Another conclave already uses that link. Change the link.' }, { status: 409 });
    }
    throw error;
  }
}
