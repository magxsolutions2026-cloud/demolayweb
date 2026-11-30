import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activityLog';
import { getAdminFromRequest } from '@/lib/auth';

/** Must match login cookie options or the browser may keep `admin_session`. */
const clearedSessionCookie = {
  path: '/' as const,
  maxAge: 0,
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
};

/** Records the sign-out of whoever the session cookie belongs to (if it is still valid). */
async function logSignOut(request: Request) {
  const admin = await getAdminFromRequest(request).catch(() => null);
  if (admin) await logActivity(request, admin, { action: 'logout', entity: 'session', entityId: admin.id, summary: `Signed out @${admin.username}` });
}

export async function POST(request: Request) {
  await logSignOut(request);
  const to = new URL('/', request.url);
  const response = NextResponse.redirect(to, 303);
  response.cookies.set('admin_session', '', clearedSessionCookie);
  return response;
}

/** Allow GET /api/admin/logout (bookmarks) — same clear + redirect. */
export async function GET(request: Request) {
  await logSignOut(request);
  const to = new URL('/', request.url);
  const response = NextResponse.redirect(to, 303);
  response.cookies.set('admin_session', '', clearedSessionCookie);
  return response;
}
