import { isFullAdmin } from './adminAccountConfig';
import { getAdminAccountById, type AdminAccountRow } from './adminAccounts';
import { readSessionAdminId } from './adminSession';

export async function getAdminIdFromRequest(request: Request): Promise<number | null> {
  const admin = await getAdminFromRequest(request);
  return admin?.id ?? null;
}

export async function getAdminFromRequest(request: Request): Promise<AdminAccountRow | null> {
  const cookie = request.headers.get('cookie') || '';
  const matches = cookie.match(/(?:^|;\s*)admin_session=([^;]+)/);
  const adminId = readSessionAdminId(matches ? decodeURIComponent(matches[1]) : null);
  if (adminId == null) return null;

  const admin = await getAdminAccountById(adminId);
  if (!admin || admin.status !== 'Active') return null;
  return admin;
}

export async function requireAdmin(request: Request) {
  const admin = await getAdminFromRequest(request);
  if (!admin) {
    const res = new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    throw res;
  }
  return admin.id;
}

export async function requireAdminSession(request: Request) {
  const admin = await getAdminFromRequest(request);
  if (!admin) {
    const res = new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    throw res;
  }
  return admin;
}

/**
 * A 403 response when this admin has the Standard role, otherwise null.
 * Use it on every delete and on admin-account management:
 *   const denied = forbidStandard(admin); if (denied) return denied;
 */
export function forbidStandard(admin: { role?: string | null }) {
  if (isFullAdmin(admin.role)) return null;
  return Response.json({ error: 'Only an Admin can do this. Ask an Admin for help.' }, { status: 403 });
}
