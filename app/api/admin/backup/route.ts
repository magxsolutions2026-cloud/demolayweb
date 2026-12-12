import { forbidStandard, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { backupStream } from '@/lib/dbBackup';

// A big database can take a while to stream.
export const maxDuration = 60;

/** Downloads a full .sql data backup of the database. Admin role only; every download is logged. */
export async function GET(request: Request) {
  let admin;
  try {
    admin = await requireAdminSession(request);
  } catch (res) {
    return res as Response;
  }
  const denied = forbidStandard(admin);
  if (denied) return denied;

  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  await logActivity(request, admin, { action: 'export', entity: 'backup', summary: 'Downloaded a full database backup' });

  return new Response(backupStream(admin.name || admin.username), {
    headers: {
      'Content-Type': 'application/sql; charset=utf-8',
      'Content-Disposition': `attachment; filename="tdlc47-backup-${stamp}.sql"`,
      'Cache-Control': 'no-store',
    },
  });
}
