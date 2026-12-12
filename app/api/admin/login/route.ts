import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cleanText } from '@/lib/validation';
import { findAdminAccountByLogin } from '@/lib/adminAccounts';
import { ADMIN_SESSION_SECONDS, createSessionValue } from '@/lib/adminSession';
import { logActivity } from '@/lib/activityLog';
import { clientIp, isLimited, rateLimit, recordHit } from '@/lib/rateLimit';
import { TURNSTILE_FAILED, verifyTurnstile } from '@/lib/turnstile';

/** Failed sign-ins allowed per account in the window, and attempts per IP. */
const FAIL_WINDOW = 15 * 60 * 1000;
const MAX_FAILS_PER_ACCOUNT = 5;
const MAX_TRIES_PER_IP = 20;
const TOO_MANY = { error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' };

function getSafeErrorDetails(error: unknown) {
  if (!(error instanceof Error)) {
    return { message: 'Non-Error value thrown' };
  }

  const details: Record<string, string> = { name: error.name };
  const safeMessage = error.message
    .replace(/postgres(?:ql)?:\/\/[^\s'"<>]+/gi, '[redacted database URL]')
    .replace(/(password\s*[=:]\s*)[^\s,;]+/gi, '$1[redacted]');
  if (safeMessage) details.message = safeMessage;

  // PostgreSQL and network errors expose useful codes without logging request data or credentials.
  const dbError = error as Error & {
    code?: unknown;
    errno?: unknown;
    syscall?: unknown;
    severity?: unknown;
    table?: unknown;
    schema?: unknown;
    constraint?: unknown;
  };
  for (const field of ['code', 'errno', 'syscall', 'severity', 'table', 'schema', 'constraint'] as const) {
    const value = dbError[field];
    if (typeof value === 'string' || typeof value === 'number') details[field] = String(value);
  }

  return details;
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  let stage = 'read_request';
  try {
    let body: { username?: unknown; email?: unknown; identifier?: unknown; password?: unknown; turnstileToken?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const identifier = cleanText(body.identifier ?? body.email ?? body.username, 255);
    const password = cleanText(body.password, 128);

    if (!identifier || !password) {
      return NextResponse.json({ error: 'Email or username and password are required' }, { status: 400 });
    }

    // Slow down password guessing: per IP, and per account no matter which IP tries.
    const failKey = `login-fail:${identifier.toLowerCase()}`;
    if (rateLimit(`login-ip:${clientIp(request)}`, MAX_TRIES_PER_IP, FAIL_WINDOW) || isLimited(failKey, MAX_FAILS_PER_ACCOUNT, FAIL_WINDOW)) {
      return NextResponse.json(TOO_MANY, { status: 429 });
    }
    if (!(await verifyTurnstile(request, body.turnstileToken))) return NextResponse.json({ error: TURNSTILE_FAILED }, { status: 400 });

    stage = 'database_lookup';
    const admin = await findAdminAccountByLogin(identifier);

    if (!admin) {
      recordHit(failKey);
      await logActivity(request, null, { action: 'login_failed', entity: 'session', summary: `Failed sign-in for unknown user “${identifier.slice(0, 80)}”` });
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    stage = 'password_verification';
    const validPassword = await bcrypt.compare(password, admin.password_hash);
    if (!validPassword) {
      recordHit(failKey);
      await logActivity(request, admin, { action: 'login_failed', entity: 'session', entityId: admin.id, summary: `Failed sign-in (wrong password) for @${admin.username}` });
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    if (admin.status !== 'Active') {
      await logActivity(request, admin, { action: 'login_failed', entity: 'session', entityId: admin.id, summary: `Blocked sign-in: @${admin.username} is inactive` });
      return NextResponse.json({ error: 'This administrator account is inactive.' }, { status: 403 });
    }

    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      path: '/',
      maxAge: ADMIN_SESSION_SECONDS,
    };

    stage = 'create_session';
    const response = NextResponse.json({ success: true });
    response.cookies.set('admin_session', createSessionValue(admin.id), cookieOptions);
    await logActivity(request, admin, { action: 'login', entity: 'session', entityId: admin.id, summary: `Signed in as @${admin.username}` });
    return response;
  } catch (err) {
    console.error('[api/admin/login] POST failed', {
      requestId,
      stage,
      databaseUrlConfigured: Boolean(process.env.DATABASE_URL),
      error: getSafeErrorDetails(err),
    });
    if (stage === 'create_session') {
      return NextResponse.json(
        { error: 'Login is not configured on the server: set ADMIN_SESSION_SECRET (32+ characters).', requestId },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: 'Database unavailable. Check Vercel runtime logs for the login error details.', requestId },
      { status: 503 },
    );
  }
}
