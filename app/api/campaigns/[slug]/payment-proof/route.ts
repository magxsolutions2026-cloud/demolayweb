import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { execute, query } from '@/lib/db';
import { logFundActivity } from '@/lib/fundActivityLog';
import { sanitizeEmail } from '@/lib/fundsValidation';
import { clientIp, rateLimit } from '@/lib/rateLimit';
import { TURNSTILE_FAILED, verifyTurnstile } from '@/lib/turnstile';
import {
  checkImageFile,
  describeStorageError,
  getSupabase,
  PRIVATE_ID_BUCKET,
  storageFileName,
  uploadToStorage,
} from '@/lib/storage';

/**
 * Buyer sends proof of payment for a pending order: a GCash/bank reference number and/or a receipt
 * screenshot. The order is matched by drive + reference code + email so strangers can't attach proof
 * to someone else's order.
 */
export async function POST(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (rateLimit(`proof:${clientIp(request)}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many attempts. Please wait a few minutes.' }, { status: 429 });
  }

  const form = await request.formData();
  if (!(await verifyTurnstile(request, form.get('turnstileToken')))) return NextResponse.json({ error: TURNSTILE_FAILED }, { status: 400 });
  const referenceCode = String(form.get('reference_code') ?? '').trim().toUpperCase().slice(0, 16);
  const email = sanitizeEmail(form.get('email'));
  const paymentRef = String(form.get('payment_ref') ?? '').replace(/\s+/g, ' ').trim().slice(0, 64) || null;
  const file = form.get('file');
  const hasFile = file instanceof File && file.size > 0;

  if (!referenceCode || !email) return NextResponse.json({ error: 'Missing order details.' }, { status: 400 });
  if (!paymentRef && !hasFile) {
    return NextResponse.json({ error: 'Enter the reference number or attach a screenshot.' }, { status: 400 });
  }
  if (hasFile) {
    const problem = checkImageFile(file);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }

  const [order] = await query<{ id: number; status: string; brother_name: string }>(
    `SELECT o.id, o.status, o.brother_name
     FROM campaign_orders o JOIN campaigns c ON c.id = o.campaign_id
     WHERE c.slug = ? AND o.reference_code = ? AND lower(o.email) = ?
     LIMIT 1`,
    [slug, referenceCode, email],
  );
  if (!order) return NextResponse.json({ error: 'We could not find that order.' }, { status: 404 });
  if (order.status !== 'pending') {
    return NextResponse.json({ error: 'This order is already marked as paid.' }, { status: 409 });
  }

  let proofPath: string | null = null;
  if (hasFile && file instanceof File) {
    proofPath = `proofs/${slug}/${storageFileName(`receipt-${referenceCode}`, file.type)}`;
    try {
      await uploadToStorage(getSupabase(), proofPath, Buffer.from(await file.arrayBuffer()), file.type, PRIVATE_ID_BUCKET);
    } catch (err) {
      console.error('[api/campaigns/payment-proof] upload failed:', err);
      return NextResponse.json({ error: describeStorageError(err) }, { status: 500 });
    }
  }

  await execute(
    `UPDATE campaign_orders
     SET payment_ref = COALESCE(?, payment_ref),
         payment_proof_path = COALESCE(?, payment_proof_path),
         payment_submitted_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [paymentRef, proofPath, order.id],
  );
  await logFundActivity('order', `Payment proof sent for ${referenceCode} (${order.brother_name})`);
  publishAdminRealtime('orders');

  return NextResponse.json({ ok: true });
}
