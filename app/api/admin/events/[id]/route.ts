import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { forbidStandard, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { cleanEventCategory, cleanLongText, cleanText } from '@/lib/validation';
import { cleanEventImages } from '@/lib/eventImages';

export async function PUT(request: Request, context: { params: Promise<{ id: string }>; }) {
  const admin = await requireAdminSession(request);

  const { id } = await context.params;
  const recordId = Number(id);
  if (!recordId) {
    return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
  }

  const body = await request.json();
  const title = cleanText(body.title, 255);
  const event_date = cleanText(body.event_date, 30);
  const event_time = cleanText(body.event_time, 64);
  const location = cleanText(body.location, 255);
  const description = cleanLongText(body.description, 2000);
  const category = cleanEventCategory(body.category);
  const image_urls = cleanEventImages(body.image_urls);
  if (!title || !event_date || !event_time || !location) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  await query(
    'UPDATE events SET title = ?, event_date = ?, event_time = ?, location = ?, description = ?, category = ?, image_urls = ? WHERE id = ?',
    [title, event_date, event_time, location, description || '', category, JSON.stringify(image_urls), recordId]
  );

  await logActivity(request, admin, { action: 'update', entity: 'event', entityId: recordId, summary: `Edited event “${title}” (${event_date})` });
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

  const [prior] = await query<{ title: string }>('SELECT title FROM events WHERE id = ?', [recordId]);
  await query('DELETE FROM events WHERE id = ?', [recordId]);
  await logActivity(request, admin, { action: 'delete', entity: 'event', entityId: recordId, summary: `Deleted event “${prior?.title ?? `#${recordId}`}”` });
  return NextResponse.json({ success: true });
}
