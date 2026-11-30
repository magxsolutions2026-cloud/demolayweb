import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { forbidStandard, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { cleanText } from '@/lib/validation';
import { clampOfficerFraming } from '@/lib/officerPhoto';

export async function PUT(request: Request, context: { params: Promise<{ id: string }>; }) {
  const admin = await requireAdminSession(request);
  const { id } = await context.params;
  const recordId = Number(id);
  if (!recordId) {
    return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
  }

  const body = await request.json();
  const name = cleanText(body.name, 255);
  const position = cleanText(body.position, 255);
  const photo_url = cleanText(body.photo_url, 512);
  const { x: photo_pos_x, y: photo_pos_y, z: photo_zoom } = clampOfficerFraming({
    photo_pos_x: body.photo_pos_x,
    photo_pos_y: body.photo_pos_y,
    photo_zoom: body.photo_zoom,
  });
  if (!name || !position) {
    return NextResponse.json({ error: 'Name and position required' }, { status: 400 });
  }

  await query(
    'UPDATE officers SET name = ?, position = ?, photo_url = ?, photo_pos_x = ?, photo_pos_y = ?, photo_zoom = ? WHERE id = ?',
    [name, position, photo_url || '', photo_pos_x, photo_pos_y, photo_zoom, recordId]
  );
  await logActivity(request, admin, { action: 'update', entity: 'officer', entityId: recordId, summary: `Edited officer ${name} (${position})` });
  return NextResponse.json({ success: true });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }>; }) {
  const admin = await requireAdminSession(request);
  const denied = forbidStandard(admin);
  if (denied) return denied;
  const { id } = await context.params;
  const recordId = Number(id);
  if (!recordId) {
    return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
  }
  const [prior] = await query<{ name: string; position: string }>('SELECT name, position FROM officers WHERE id = ?', [recordId]);
  await query('DELETE FROM officers WHERE id = ?', [recordId]);
  await logActivity(request, admin, { action: 'delete', entity: 'officer', entityId: recordId, summary: `Removed officer ${prior ? `${prior.name} (${prior.position})` : `#${recordId}`}` });
  return NextResponse.json({ success: true });
}
