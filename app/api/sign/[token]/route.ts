import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { stampSignedPdf, type SigPositions } from '@/lib/stamp-signatures';

// Public endpoints for the client-facing /sign/<token> page.
// No auth — the token itself is the credential.
type Ctx = { params: { token: string } };

// GET returns public metadata + file URL + flags (signed? etc).
// Also stamps firstViewedAt / lastViewedAt / viewCount.
export async function GET(req: NextRequest, { params }: Ctx) {
  if (!prisma) return NextResponse.json({ error: 'NO_DB' }, { status: 503 });
  const row = await prisma.agreement.findUnique({ where: { shareToken: params.token } });
  if (!row || row.status === 'archived') return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  // Only bump the view counter if it's not already signed, and only
  // when this looks like an actual page load (not a background fetch).
  const isPageLoad = req.headers.get('sec-fetch-mode') !== 'cors';
  if (isPageLoad) {
    await prisma.agreement.update({
      where: { id: row.id },
      data: {
        viewCount: { increment: 1 },
        firstViewedAt: row.firstViewedAt ?? new Date(),
        lastViewedAt: new Date(),
        status: row.status === 'sent' ? 'viewed' : row.status
      }
    });
  }

  return NextResponse.json({
    agreement: {
      id: row.id,
      kind: row.kind,
      title: row.title,
      clientName: row.clientName,
      clientCompany: row.clientCompany,
      projectRef: row.projectRef,
      fileUrl: row.fileUrl,
      fileName: row.fileName,
      signedFileUrl: row.signedFileUrl,
      status: row.status,
      signedAt: row.signedAt,
      signerName: row.signerName,
      signatureDataUrl: row.status === 'signed' ? row.signatureDataUrl : null,
      providerSignerName: row.providerSignerName,
      providerSignedAt: row.providerSignedAt,
      providerSignatureDataUrl: row.providerSignatureDataUrl
    }
  });
}

// POST saves the signature.
// Body: { signerName, signerEmail?, signatureDataUrl, agree: true }
export async function POST(req: NextRequest, { params }: Ctx) {
  if (!prisma) return NextResponse.json({ error: 'NO_DB' }, { status: 503 });
  const row = await prisma.agreement.findUnique({ where: { shareToken: params.token } });
  if (!row || row.status === 'archived') return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (row.kind !== 'agreement') return NextResponse.json({ error: 'NOT_SIGNABLE' }, { status: 400 });
  if (row.status === 'signed') return NextResponse.json({ error: 'ALREADY_SIGNED' }, { status: 409 });

  let body: {
    signerName?: string;
    signerEmail?: string;
    signatureDataUrl?: string;
    agree?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const { signerName, signerEmail, signatureDataUrl, agree } = body;
  if (!signerName?.trim()) return NextResponse.json({ error: 'MISSING_NAME' }, { status: 400 });
  if (!signatureDataUrl || !signatureDataUrl.startsWith('data:image/png;base64,')) {
    return NextResponse.json({ error: 'MISSING_SIGNATURE' }, { status: 400 });
  }
  // Rough size guard — a generous canvas is ~ a few hundred KB base64;
  // reject anything over 1.5MB to stop abuse.
  if (signatureDataUrl.length > 1_500_000) {
    return NextResponse.json({ error: 'SIGNATURE_TOO_LARGE' }, { status: 400 });
  }
  if (!agree) return NextResponse.json({ error: 'MUST_AGREE' }, { status: 400 });

  // Derive an IP — Vercel sets x-forwarded-for; fall back to x-real-ip.
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    null;
  const ua = req.headers.get('user-agent') ?? null;

  const updated = await prisma.agreement.update({
    where: { id: row.id },
    data: {
      signatureDataUrl,
      signerName: signerName.trim(),
      signerEmail: signerEmail?.trim() || null,
      signedAt: new Date(),
      signedIp: ip,
      signedUserAgent: ua,
      status: 'signed',
      lastViewedAt: new Date()
    }
  });

  // If the provider has already signed, stamp both signatures onto the
  // original PDF and store the signed copy's URL. Non-fatal — the row
  // is still "signed" in the DB even if stamping fails; the admin can
  // retry later.
  let signedFileUrl: string | null = updated.signedFileUrl;
  if (
    updated.providerSignatureDataUrl &&
    updated.providerSignerName &&
    updated.providerSignedAt &&
    updated.signatureDataUrl &&
    updated.signerName &&
    updated.signedAt
  ) {
    try {
      signedFileUrl = await stampSignedPdf({
        originalPdfUrl: updated.fileUrl,
        originalFileName: updated.fileName,
        title: updated.title,
        providerSignatureDataUrl: updated.providerSignatureDataUrl,
        providerSignerName: updated.providerSignerName,
        providerSignedAt: updated.providerSignedAt,
        clientSignatureDataUrl: updated.signatureDataUrl,
        clientSignerName: updated.signerName,
        clientSignedAt: updated.signedAt,
        positions: (updated.signaturePositions as SigPositions | null) ?? null
      });
      await prisma.agreement.update({ where: { id: updated.id }, data: { signedFileUrl } });
    } catch (e) {
      console.error('stampSignedPdf failed', e);
    }
  }

  return NextResponse.json({
    ok: true,
    signedAt: updated.signedAt,
    signedFileUrl
  });
}

export const runtime = 'nodejs';
