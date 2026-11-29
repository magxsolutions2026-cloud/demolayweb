import 'server-only';

import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const MAX_FILE_SIZE = 5 * 1024 * 1024;
export const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
/** Public bucket for site images (news, officers, products, payment QR codes). */
export const PUBLIC_BUCKET = 'uploads';
/** Private bucket for buyers' ID photos; read only through short-lived signed URLs. */
export const PRIVATE_ID_BUCKET = 'order-ids';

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

/**
 * Supabase project ref from a working Postgres connection string: DATABASE_URL, or the POSTGRES_* vars the
 * Vercel–Supabase integration manages (pooler user `postgres.<ref>` or host `db.<ref>.supabase.co`).
 */
function projectRefFromDatabaseUrl(): string | null {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.POSTGRES_URL_NON_POOLING,
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const db = new URL(candidate.trim().replace(/^['"]|['"]$/g, ''));
      const fromUser = decodeURIComponent(db.username).match(/^postgres\.([a-z0-9]{15,30})$/i)?.[1];
      const fromHost = db.hostname.match(/^db\.([a-z0-9]{15,30})\.supabase\.co$/i)?.[1];
      const ref = fromUser || fromHost;
      if (ref) return ref;
    } catch {
      /* try the next one */
    }
  }
  return null;
}

/**
 * Cleans common SUPABASE_URL mistakes (quotes, spaces, missing https://, a trailing /rest/v1 path)
 * and falls back to the project URL implied by DATABASE_URL.
 */
export function resolveSupabaseUrl(): string | null {
  const dbRef = projectRefFromDatabaseUrl();
  const raw = String(process.env.SUPABASE_URL ?? '').trim().replace(/^['"]|['"]$/g, '').trim();
  if (raw) {
    try {
      const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      const envRef = url.hostname.match(/^([a-z0-9]+)\.supabase\.co$/i)?.[1];
      // The database connection is known to work, so its project wins over a mistyped SUPABASE_URL.
      if (dbRef && envRef && envRef.toLowerCase() !== dbRef.toLowerCase()) {
        console.warn(`[storage] SUPABASE_URL project "${envRef}" does not match DATABASE_URL project "${dbRef}"; using "${dbRef}".`);
        return `https://${dbRef}.supabase.co`;
      }
      return url.origin;
    } catch {
      /* fall through to DATABASE_URL */
    }
  }
  return dbRef ? `https://${dbRef}.supabase.co` : null;
}

export function getSupabase(): SupabaseClient {
  const url = resolveSupabaseUrl();
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim().replace(/^['"]|['"]$/g, '');
  if (!url || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables');
  }
  // Server-only — the service role key never reaches the browser.
  return createClient(url, serviceRoleKey, { auth: { persistSession: false } });
}

/** Upload to a bucket, creating it on first use (public or private). */
export async function uploadToStorage(
  supabase: SupabaseClient,
  path: string,
  body: Buffer,
  contentType: string,
  bucket = PUBLIC_BUCKET,
) {
  let { error } = await supabase.storage.from(bucket).upload(path, body, { contentType, upsert: false });

  if (error && /bucket not found/i.test(error.message)) {
    const { error: createError } = await supabase.storage.createBucket(bucket, { public: bucket === PUBLIC_BUCKET });
    if (createError && !/already exists|duplicate/i.test(createError.message)) {
      throw createError;
    }
    ({ error } = await supabase.storage.from(bucket).upload(path, body, { contentType, upsert: false }));
  }

  if (error) throw error;
}

/** Random, non-guessable file name keeping a hint of the original. */
export function storageFileName(originalName: string, mimeType: string) {
  const token = crypto.randomBytes(8).toString('hex');
  return `${Date.now()}-${sanitizeBaseName(originalName)}-${token}.${extensionFromMime(mimeType)}`;
}

/** Validates an uploaded image File; returns an error message or null. */
export function checkImageFile(file: unknown): string | null {
  if (!(file instanceof File)) return 'No file provided';
  if (!ALLOWED_MIME.has(file.type)) return 'Please upload a JPG, PNG, WEBP or GIF image.';
  if (file.size > MAX_FILE_SIZE) return 'File too large (max 5MB).';
  return null;
}

/** Readable reason + setup hint for a failed storage call. */
export function describeStorageError(err: unknown): string {
  const e = err as { message?: unknown; cause?: { code?: string; message?: string }; originalError?: { cause?: { code?: string } } };
  const cause = e?.cause?.code || e?.originalError?.cause?.code || e?.cause?.message || '';
  const reason = `${err instanceof Error ? err.message : String(e?.message ?? err)}${cause ? ` (${cause})` : ''}`;
  let hint = '';
  if (/row-level security|unauthorized|jwt|signature|invalid compact|403/i.test(reason)) {
    hint = ' Check that SUPABASE_SERVICE_ROLE_KEY is the service_role key (not the anon key) for this project.';
  } else if (/mime|content type/i.test(reason)) {
    hint = ' The storage bucket only allows some file types; allow image/* in Supabase Storage settings.';
  } else if (/size|too large|payload/i.test(reason)) {
    hint = ' The storage bucket has a smaller file size limit; raise it in Supabase Storage settings.';
  } else if (/fetch failed|ENOTFOUND|getaddrinfo|network/i.test(reason)) {
    hint = ` Could not reach ${resolveSupabaseUrl() ?? 'Supabase'}. In Vercel set SUPABASE_URL to exactly https://<project-ref>.supabase.co (Supabase → Project Settings → API), then redeploy.`;
  }
  return `Storage upload failed: ${reason}.${hint}`;
}

/** Short-lived links for private files (admin viewing ID photos). Missing files map to null. */
export async function signedUrls(paths: string[], bucket = PRIVATE_ID_BUCKET, expiresIn = 60 * 60): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (paths.length === 0) return out;
  try {
    const { data } = await getSupabase().storage.from(bucket).createSignedUrls(paths, expiresIn);
    for (const row of data ?? []) if (row.path && row.signedUrl) out.set(row.path, row.signedUrl);
  } catch (err) {
    console.error('[storage] signedUrls failed', err);
  }
  return out;
}
