import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { serializeNewsImageUrls } from '@/lib/newsImages';
import { forbidStandard, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { htmlToPlainText } from '@/lib/plainText';
import { cleanBoolean, cleanLongText, cleanText } from '@/lib/validation';

function toSlug(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminSession(request);
  const { id } = await context.params;
  const recordId = Number(id);
  if (!recordId) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });

  const body = await request.json();
  const title = cleanText(body.title, 255);
  const slug = cleanText(body.slug, 255);
  const summary = cleanLongText(htmlToPlainText(body.summary), 1200);
  const content = cleanLongText(htmlToPlainText(body.content), 12000);
  const imageUrls = serializeNewsImageUrls(body.image_urls);
  const is_published = cleanBoolean(body.is_published);
  const published_at = body.published_at;
  if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 });

  const safeSlug = toSlug(slug || title);

  const existing = await query<{ id: number }>(
    'SELECT id FROM news WHERE id = ? LIMIT 1',
    [recordId]
  );
  if (!existing[0]) {
    return NextResponse.json({ error: 'News not found' }, { status: 404 });
  }

  await query(
    'UPDATE news SET title = ?, slug = ?, summary = ?, content = ?, image_urls = ?, is_published = ?, published_at = ? WHERE id = ?',
    [title, safeSlug, summary || '', content || '', imageUrls, is_published ? 1 : 0, published_at || new Date(), recordId]
  );
  await logActivity(request, admin, { action: 'update', entity: 'news', entityId: recordId, summary: `Edited news “${title}”${is_published ? '' : ' (draft)'}` });
  return NextResponse.json({ success: true });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminSession(request);
  const denied = forbidStandard(admin);
  if (denied) return denied;
  const { id } = await context.params;
  const recordId = Number(id);
  if (!recordId) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });

  const [prior] = await query<{ title: string }>('SELECT title FROM news WHERE id = ?', [recordId]);
  await query('DELETE FROM news WHERE id = ?', [recordId]);
  await logActivity(request, admin, { action: 'delete', entity: 'news', entityId: recordId, summary: `Deleted news “${prior?.title ?? `#${recordId}`}”` });
  return NextResponse.json({ success: true });
}
