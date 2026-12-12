import 'server-only';

import { query } from '@/lib/db';

export type ActivityAction = 'create' | 'update' | 'delete' | 'status' | 'email' | 'login' | 'login_failed' | 'logout' | 'export';

export type ActivityEntity =
  | 'event'
  | 'news'
  | 'officer'
  | 'petition'
  | 'order'
  | 'drive'
  | 'conclave'
  | 'fund_source'
  | 'disbursement'
  | 'term'
  | 'account'
  | 'site_content'
  | 'session'
  | 'backup';

type Actor = { id: number; name?: string | null; username?: string | null } | null;

function clientIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (forwarded || request.headers.get('x-real-ip') || '').slice(0, 64) || null;
}

/**
 * Records one admin action in `admin_activity` (append-only). Call it after the change succeeded.
 * Never throws: a logging failure must not undo or block the real action.
 */
export async function logActivity(
  request: Request,
  actor: Actor,
  entry: { action: ActivityAction; entity: ActivityEntity; entityId?: number | null; summary: string },
) {
  try {
    await query(
      'INSERT INTO admin_activity (admin_id, admin_name, action, entity, entity_id, summary, ip) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        actor?.id ?? null,
        (actor?.name || actor?.username || '').slice(0, 160),
        entry.action,
        entry.entity,
        entry.entityId ?? null,
        entry.summary.slice(0, 500),
        clientIp(request),
      ],
    );
  } catch (error) {
    console.error('[activityLog] could not record activity', error instanceof Error ? error.message : error);
  }
}
