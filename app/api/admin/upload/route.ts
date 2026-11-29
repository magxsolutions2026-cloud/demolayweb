import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import {
  checkImageFile,
  describeStorageError,
  getSupabase,
  PUBLIC_BUCKET,
  storageFileName,
  uploadToStorage,
} from '@/lib/storage';

export async function POST(request: Request) {
  await requireAdmin(request);

  let supabase;
  try {
    supabase = getSupabase();
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Storage is not configured.' }, { status: 500 });
  }

  const file = (await request.formData()).get('file');
  const problem = checkImageFile(file);
  if (problem || !(file instanceof File)) return NextResponse.json({ error: problem ?? 'No file provided' }, { status: 400 });

  const fileName = storageFileName(file.name, file.type);
  try {
    await uploadToStorage(supabase, fileName, Buffer.from(await file.arrayBuffer()), file.type, PUBLIC_BUCKET);
  } catch (err) {
    console.error('[api/admin/upload] Supabase Storage upload failed:', err);
    return NextResponse.json({ error: describeStorageError(err) }, { status: 500 });
  }

  const { data } = supabase.storage.from(PUBLIC_BUCKET).getPublicUrl(fileName);
  return NextResponse.json({ success: true, url: data.publicUrl, name: fileName, size: file.size, type: file.type });
}
