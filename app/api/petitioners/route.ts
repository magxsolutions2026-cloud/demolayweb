import { NextResponse } from 'next/server';
import { publishAdminRealtime } from '@/lib/adminRealtime';
import { query } from '@/lib/db';
import { clientIp, rateLimit } from '@/lib/rateLimit';
import { TURNSTILE_FAILED, verifyTurnstile } from '@/lib/turnstile';
import { cleanEmail, cleanLongText, cleanText, isValidEmail } from '@/lib/validation';

export async function POST(request: Request) {
  if (rateLimit(`petition:${clientIp(request)}`, 5, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many submissions. Please try again later.' }, { status: 429 });
  }
  const contentType = request.headers.get('content-type') || '';
  let payload: Record<string, FormDataEntryValue | string> = {};

  if (contentType.includes('application/json')) {
    payload = await request.json();
  } else {
    const formData = await request.formData();
    payload = Object.fromEntries(formData.entries());
  }

  const { name, age, email, phone, address, school, reason, website } = payload;
  // Honeypot filled in: a bot. Pretend it worked and save nothing.
  if (String(website ?? '').trim()) return NextResponse.json({ success: true });
  if (!(await verifyTurnstile(request, payload.turnstileToken))) return NextResponse.json({ error: TURNSTILE_FAILED }, { status: 400 });
  const safeName = cleanText(name, 255);
  const safeEmail = cleanEmail(email, 255);
  const safeReason = cleanLongText(reason, 2000);
  const safePhone = cleanText(phone, 80);
  const safeAddress = cleanLongText(address, 500);
  const safeSchool = cleanText(school, 255);
  const parsedAge = Number(age);
  const safeAge = age && Number.isInteger(parsedAge) && parsedAge > 0 && parsedAge < 120 ? parsedAge : null;

  if (!safeName || !safeEmail || !safeReason) {
    return NextResponse.json({ error: 'name, email and reason are required' }, { status: 400 });
  }

  if (!isValidEmail(safeEmail)) {
    return NextResponse.json({ error: 'A valid email address is required.' }, { status: 400 });
  }

  await query('INSERT INTO petitioners (name, age, email, phone, address, school, reason) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [safeName, safeAge, safeEmail, safePhone, safeAddress, safeSchool, safeReason]);
  publishAdminRealtime('petitioners');

  return NextResponse.json({ success: true });
}
