import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/require-admin';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const { id } = await params;
  const body = (await req.json().catch(() => null)) as {
    signatureDataUrl?: string;
    signerName?: string;
  } | null;

  const name = (body?.signerName ?? '').trim();
  const sig = body?.signatureDataUrl ?? '';
  if (!name) return NextResponse.json({ error: 'MISSING_NAME' }, { status: 400 });
  if (!sig.startsWith('data:image/png;base64,')) {
    return NextResponse.json({ error: 'INVALID_SIGNATURE' }, { status: 400 });
  }
  if (sig.length > 1_500_000) {
    return NextResponse.json({ error: 'SIGNATURE_TOO_LARGE' }, { status: 400 });
  }

  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    null;

  if (!prisma) return NextResponse.json({ error: 'NO_DB' }, { status: 503 });
  const existing = await prisma.agreement.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (existing.providerSignedAt) {
    return NextResponse.json({ error: 'ALREADY_SIGNED' }, { status: 409 });
  }
  const updated = await prisma.agreement.update({
    where: { id },
    data: {
      providerSignatureDataUrl: sig,
      providerSignerName: name,
      providerSignedAt: new Date(),
      providerSignedIp: ip
    }
  });
  return NextResponse.json({ ok: true, providerSignedAt: updated.providerSignedAt });
}

export const runtime = 'nodejs';
