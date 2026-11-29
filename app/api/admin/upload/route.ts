import { NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { requireAdmin } from '@/lib/auth';
import crypto from 'crypto';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const BUCKET = 'uploads';

function sanitizeBaseName(name: string) {
  return name
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'image';
}

function extensionFromMime(mimeType: string) {
  switch (mimeType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    default:
      return 'bin';
  }
}

/** Supabase project ref from DATABASE_URL (pooler user `postgres.<ref>` or host `db.<ref>.supabase.co`). */
function projectRefFromDatabaseUrl(): string | null {
  try {
    const db = new URL(process.env.DATABASE_URL || '');
    const fromUser = decodeURIComponent(db.username).match(/^postgres\.([a-z0-9]{15,30})$/i)?.[1];
    const fromHost = db.hostname.match(/^db\.([a-z0-9]{15,30})\.supabase\.co$/i)?.[1];
    return fromUser || fromHost || null;
  } catch {
    return null;
  }
}

/**
 * Cleans common SUPABASE_URL mistakes (quotes, spaces, missing https://, a trailing /rest/v1 path)
 * and falls back to the project URL implied by DATABASE_URL.
 */
function resolveSupabaseUrl(): string | null {
  const raw = String(process.env.SUPABASE_URL ?? '').trim().replace(/^['"]|['"]$/g, '').trim();
  if (raw) {
    try {
      const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      return url.origin;
    } catch {
      /* fall through to DATABASE_URL */
    }
  }
  const ref = projectRefFromDatabaseUrl();
  return ref ? `https://${ref}.supabase.co` : null;
}

function getSupabase(): SupabaseClient {
  const url = resolveSupabaseUrl();
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim().replace(/^['"]|['"]$/g, '');
  if (!url || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables');
  }
  // Server-only route (behind requireAdmin) — service role key never reaches the browser.
  return createClient(url, serviceRoleKey, { auth: { persistSession: false } });
}

async function uploadToStorage(supabase: SupabaseClient, path: string, body: Buffer, contentType: string) {
  let { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType, upsert: false });

  if (error && /bucket not found/i.test(error.message)) {
    // First upload on a fresh project: create the public bucket, then retry once.
    const { error: createError } = await supabase.storage.createBucket(BUCKET, { public: true });
    if (createError && !/already exists|duplicate/i.test(createError.message)) {
      throw createError;
    }
    ({ error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType, upsert: false }));
  }

  if (error) throw error;
}

export async function POST(request: Request) {
  await requireAdmin(request);

  let supabase: SupabaseClient;
  try {
    supabase = getSupabase();
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Storage is not configured.' }, { status: 500 });
  }

  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }

  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json({ error: 'Unsupported file type' }, { status: 400 });
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: 'File too large (max 5MB)' }, { status: 400 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const fileBuffer = Buffer.from(arrayBuffer);

  const baseName = sanitizeBaseName(file.name);
  const extension = extensionFromMime(file.type);
  const uniqueToken = crypto.randomBytes(6).toString('hex');
  const fileName = `${Date.now()}-${baseName}-${uniqueToken}.${extension}`;

  try {
    await uploadToStorage(supabase, fileName, fileBuffer, file.type);
  } catch (err) {
    console.error('[api/admin/upload] Supabase Storage upload failed:', err);
    const e = err as { message?: unknown; cause?: { code?: string; message?: string }; originalError?: { cause?: { code?: string } } };
    const cause = e?.cause?.code || e?.originalError?.cause?.code || e?.cause?.message || '';
    const reason = `${err instanceof Error ? err.message : String(e?.message ?? err)}${cause ? ` (${cause})` : ''}`;
    let hint = '';
    if (/row-level security|unauthorized|jwt|signature|invalid compact|403/i.test(reason)) {
      hint = ' Check that SUPABASE_SERVICE_ROLE_KEY is the service_role key (not the anon key) for this project.';
    } else if (/mime|content type/i.test(reason)) {
      hint = ' The "uploads" bucket only allows some file types; allow image/* in Supabase Storage settings.';
    } else if (/size|too large|payload/i.test(reason)) {
      hint = ' The "uploads" bucket has a smaller file size limit; raise it in Supabase Storage settings.';
    } else if (/fetch failed|ENOTFOUND|getaddrinfo|network/i.test(reason)) {
      hint = ` Could not reach ${resolveSupabaseUrl() ?? 'Supabase'}. In Vercel set SUPABASE_URL to exactly https://<project-ref>.supabase.co (Supabase → Project Settings → API), then redeploy.`;
    }
    return NextResponse.json({ error: `Storage upload failed: ${reason}.${hint}` }, { status: 500 });
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(fileName);

  return NextResponse.json({
    success: true,
    url: data.publicUrl,
    name: fileName,
    size: file.size,
    type: file.type,
  });
}
