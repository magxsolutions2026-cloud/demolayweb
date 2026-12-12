import { NextResponse } from 'next/server';
import { createAdminAccount, isAdminAccountError } from '@/lib/adminAccounts';
import { logActivity } from '@/lib/activityLog';
import { timingSafeEqual } from 'node:crypto';
import { clientIp, rateLimit } from '@/lib/rateLimit';
import { cleanEmail, cleanText, isValidEmail } from '@/lib/validation';

/** Compares the setup key in constant time; false when no key is configured. */
function setupKeyMatches(given: string) {
  const expected = process.env.ADMIN_SETUP_KEY;
  if (!expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (rateLimit(`admin-register:${clientIp(request)}`, 5, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many attempts. Please wait an hour.' }, { status: 429 });
  }
  try {
    const body = await request.json();
    const username = cleanText(body.username, 100);
    const name = cleanText(body.name, 160) || username || 'Administrator';
    const setupKey = cleanText(body.setupKey, 255);
    const rawEmail = cleanText(body.email, 255);
    const email =
      cleanEmail(
        rawEmail ||
          (isValidEmail(username)
            ? username
            : `${(username || 'admin').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'admin'}@admin.local`),
        255,
      );

    if (!username || !body.password || !setupKey) {
      return NextResponse.json({ error: 'username, password, setupKey required' }, { status: 400 });
    }

    if (!setupKeyMatches(setupKey)) {
      return NextResponse.json({ error: 'Invalid setup key' }, { status: 403 });
    }

    const created = await createAdminAccount({
      username,
      name,
      email,
      password: body.password,
      role: body.role,
      status: body.status,
    });

    await logActivity(request, created ?? null, { action: 'create', entity: 'account', entityId: created?.id ?? null, summary: `Registered admin account ${name} (@${username}) with the setup key` });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (isAdminAccountError(error)) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[api/admin/register] POST failed:', error);
    return NextResponse.json({ error: 'Could not create administrator account.' }, { status: 500 });
  }
}
