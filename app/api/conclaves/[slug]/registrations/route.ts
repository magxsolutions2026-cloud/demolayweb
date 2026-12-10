import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { feeFor, insertRegistration, isRegistrationOpen, kindForToday, loadConclave, parseDelegates } from '@/lib/conclaves';
import { withTransaction } from '@/lib/db';
import { logFundActivity } from '@/lib/fundActivityLog';
import { looksLikeEmail, sanitizeEmail, sanitizePhone, sanitizeTitle } from '@/lib/fundsValidation';
import { sendConclaveEmail } from '@/lib/orderEmail';
import { clientIp, rateLimit } from '@/lib/rateLimit';

/** A visiting chapter signs up its delegates. The fee (early bird or regular) is set here, never by the browser. */
export async function POST(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  // Bots fill every field; people never see this one.
  if (String(body.website ?? '').trim()) return NextResponse.json({ ok: true, referenceCode: 'CV-00000', total: 0, kind: 'early_bird' });
  if (rateLimit(`conclave:${clientIp(request)}`, 6, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many sign-ups from this device. Please wait a few minutes.' }, { status: 429 });
  }

  const conclave = await loadConclave({ slug });
  if (!conclave) return NextResponse.json({ error: 'Conclave not found.' }, { status: 404 });
  if (!isRegistrationOpen(conclave)) return NextResponse.json({ error: 'Registration for this conclave is closed.' }, { status: 409 });

  const chapter = sanitizeTitle(body.chapter_name);
  const contact = sanitizeTitle(body.contact_name);
  const email = sanitizeEmail(body.email);
  if (!chapter) return NextResponse.json({ error: 'Please enter your chapter.' }, { status: 400 });
  if (!contact) return NextResponse.json({ error: 'Please enter the contact person.' }, { status: 400 });
  if (!email || !looksLikeEmail(email)) return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });

  const kind = kindForToday(conclave);
  const delegates = parseDelegates(body.delegates, feeFor(conclave, kind), false);
  if (typeof delegates === 'string') return NextResponse.json({ error: delegates }, { status: 400 });

  const result = await withTransaction((tx) =>
    insertRegistration(tx, conclave.id, { chapter_name: chapter, contact_name: contact, email, phone: sanitizePhone(body.phone) || null, kind }, delegates),
  );

  await logFundActivity('conclave', `New conclave registration ${result.referenceCode} for ${conclave.name}: ${chapter}, ${delegates.length} delegate(s)`);
  publishAdminRealtime('orders');
  const emailed = await sendConclaveEmail({
    to: email,
    name: contact,
    conclaveName: conclave.name,
    referenceCode: result.referenceCode,
    kind: 'registered',
    delegates: delegates.map((d) => d.full_name),
    total: result.total,
  });

  return NextResponse.json({ ok: true, referenceCode: result.referenceCode, total: result.total, kind, emailed });
}
