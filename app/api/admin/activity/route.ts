import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { query } from '@/lib/db';

const ENTITIES = new Set([
  'event', 'news', 'officer', 'petition', 'order', 'drive', 'fund_source', 'disbursement', 'term', 'account', 'site_content', 'session',
]);

/**
 * Admin activity log, newest first (read-only; the log cannot be edited or deleted).
 * Query: `limit` (max 500), `before` (id cursor for older entries), `admin` (admin id), `entity` (comma list).
 */
export async function GET(request: Request) {
  await requireAdmin(request);
  const url = new URL(request.url);
  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 200));
  const before = Number(url.searchParams.get('before')) || 0;
  const adminId = Number(url.searchParams.get('admin')) || 0;
  const entities = (url.searchParams.get('entity') || '')
    .split(',')
    .map((e) => e.trim())
    .filter((e) => ENTITIES.has(e));

  const where: string[] = [];
  const params: (string | number)[] = [];
  if (before > 0) {
    where.push('id < ?');
    params.push(before);
  }
  if (adminId > 0) {
    where.push('admin_id = ?');
    params.push(adminId);
  }
  if (entities.length) {
    where.push(`entity IN (${entities.map(() => '?').join(', ')})`);
    params.push(...entities);
  }

  try {
    const rows = await query(
      `SELECT id, admin_id, admin_name, action, entity, entity_id, summary, ip, created_at
       FROM admin_activity ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY id DESC LIMIT ?`,
      [...params, limit + 1],
    );
    return NextResponse.json({ entries: rows.slice(0, limit), hasMore: rows.length > limit });
  } catch (error) {
    console.error('[api/admin/activity] GET failed', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: 'Could not load the activity log. Apply db-migration-admin-activity.sql in Supabase first.' },
      { status: 500 },
    );
  }
}
