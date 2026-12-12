import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { execute, query } from '@/lib/db';
import { logFundActivity } from '@/lib/fundActivityLog';
import { sanitizeEmail } from '@/lib/fundsValidation';
import { clientIp, rateLimit } from '@/lib/rateLimit';
import { TURNSTILE_FAILED, verifyTurnstile } from '@/lib/turnstile';
import { checkImageFile, describeStorageError, getSupabase, PRIVATE_ID_BUCKET, storageFileName, uploadToStorage } from '@/lib/storage';

/**
 * A chapter sends proof of payment for its pending registration: a reference number and/or a receipt
 * screenshot. Matched by conclave + reference code + email so strangers can't attach proof to another chapter.
 */
export async function POST(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (rateLimit(`conclave-proof:${clientIp(request)}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many attempts. Please wait a few minutes.' }, { status: 429 });
  }

  const form = await request.formData();
  if (!(await verifyTurnstile(request, form.get('turnstileToken')))) return NextResponse.json({ error: TURNSTILE_FAILED }, { status: 400 });
  const referenceCode = String(form.get('reference_code') ?? '').trim().toUpperCase().slice(0, 16);
  const email = sanitizeEmail(form.get('email'));
  const paymentRef = String(form.get('payment_ref') ?? '').replace(/\s+/g, ' ').trim().slice(0, 64) || null;
  const file = form.get('file');
  const hasFile = file instanceof File && file.size > 0;

  if (!referenceCode || !email) return NextResponse.json({ error: 'Missing registration details.' }, { status: 400 });
  if (!paymentRef && !hasFile) return NextResponse.json({ error: 'Enter the reference number or attach a screenshot.' }, { status: 400 });
  if (hasFile) {
    const problem = checkImageFile(file);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }

  const [reg] = await query<{ id: number; status: string; chapter_name: string }>(
    `SELECT r.id, r.status, r.chapter_name
     FROM conclave_registrations r JOIN conclaves c ON c.id = r.conclave_id
     WHERE c.slug = ? AND r.reference_code = ?
       AND (lower(r.email) = ? OR EXISTS (SELECT 1 FROM conclave_delegates d WHERE d.registration_id = r.id AND lower(d.email) = ?))
     LIMIT 1`,
    [slug, referenceCode, email, email],
  );
  if (!reg) return NextResponse.json({ error: 'We could not find that registration.' }, { status: 404 });
  if (reg.status !== 'pending') return NextResponse.json({ error: 'This registration is already settled.' }, { status: 409 });

  let proofPath: string | null = null;
  if (hasFile && file instanceof File) {
    proofPath = `conclaves/${slug}/${storageFileName(`receipt-${referenceCode}`, file.type)}`;
    try {
      await uploadToStorage(getSupabase(), proofPath, Buffer.from(await file.arrayBuffer()), file.type, PRIVATE_ID_BUCKET);
    } catch (err) {
      console.error('[api/conclaves/payment-proof] upload failed:', err);
      return NextResponse.json({ error: describeStorageError(err) }, { status: 500 });
    }
  }

  await execute(
    `UPDATE conclave_registrations
     SET payment_ref = COALESCE(?, payment_ref), payment_proof_path = COALESCE(?, payment_proof_path),
         payment_submitted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [paymentRef, proofPath, reg.id],
  );
  await logFundActivity('conclave', `Payment proof sent for ${referenceCode} (${reg.chapter_name})`);
  publishAdminRealtime('orders');
  return NextResponse.json({ ok: true });
}
