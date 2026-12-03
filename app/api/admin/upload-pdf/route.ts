import { NextResponse, type NextRequest } from 'next/server';
import { put } from '@vercel/blob';
import { requireAdmin } from '@/lib/require-admin';

// POST /api/admin/upload-pdf
// multipart/form-data with a single `file` field, PDF only, 25MB cap.
// Returns { url, pathname }.
export async function POST(req: NextRequest) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      { error: 'BLOB_READ_WRITE_TOKEN not set. Create a Vercel Blob store and redeploy.' },
      { status: 503 }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'INVALID_FORM_DATA' }, { status: 400 });
  }
  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'NO_FILE' }, { status: 400 });
  }
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    return NextResponse.json({ error: 'NOT_A_PDF' }, { status: 400 });
  }
  if (file.size > 25 * 1024 * 1024) {
    return NextResponse.json({ error: 'FILE_TOO_LARGE_MAX_25MB' }, { status: 400 });
  }

  const now = new Date();
  const yyyymm = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80);
  const path = `agreements/${yyyymm}/${Date.now()}-${safeName}`;

  try {
    const blob = await put(path, file, {
      access: 'public',
      addRandomSuffix: false,
      contentType: 'application/pdf'
    });
    return NextResponse.json({ url: blob.url, pathname: blob.pathname });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'UPLOAD_FAILED' }, { status: 500 });
  }
}

export const runtime = 'nodejs';
