import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/require-admin';
import { randomBytes } from 'crypto';
import { stampSignedPdf, type SigPositions } from '@/lib/stamp-signatures';

type Ctx = { params: { id: string } };

// Produces a readable share token like "al-quran-app-rebrand-x3k9p2m1":
// a kebab-cased project slug (≤30 chars) + 8 random base36 chars,
// collision-resistant enough for our volume (36^8 ≈ 2.8 trillion).
function prettyShareToken(label: string): string {
  const slug = label
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
    .replace(/-+$/, '');
  const code = randomBytes(6).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
  return slug ? `${slug}-${code}` : code;
}

// GET /api/admin/agreements/:id → full row (including signature data URL)
export async function GET(_req: NextRequest, { params }: Ctx) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;
  if (!prisma) return NextResponse.json({ error: 'NO_DB' }, { status: 503 });

  const row = await prisma.agreement.findUnique({ where: { id: params.id } });
  if (!row) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  return NextResponse.json({ agreement: row });
}

// PATCH /api/admin/agreements/:id
// Supports:
//  { action: "share" }    → mints a share token (if missing) + sets status="sent"
//  { action: "revoke" }   → clears the share token, status="draft"
//  { action: "archive" }  → status="archived"
//  { action: "reset" }    → clears signature + reverts status (useful in dev)
//  { title?, clientName?, clientCompany?, projectRef?, notes? } → edit metadata
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;
  if (!prisma) return NextResponse.json({ error: 'NO_DB' }, { status: 503 });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const existing = await prisma.agreement.findUnique({ where: { id: params.id } });
  if (!existing) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const action = typeof body.action === 'string' ? body.action : null;

  if (action === 'share') {
    const token = existing.shareToken ?? prettyShareToken(existing.projectRef ?? existing.title);
    const updated = await prisma.agreement.update({
      where: { id: params.id },
      data: {
        shareToken: token,
        status: existing.status === 'signed' ? existing.status : 'sent'
      }
    });
    return NextResponse.json({ agreement: updated });
  }

  if (action === 'revoke') {
    const updated = await prisma.agreement.update({
      where: { id: params.id },
      data: { shareToken: null, status: 'draft' }
    });
    return NextResponse.json({ agreement: updated });
  }

  if (action === 'archive') {
    const updated = await prisma.agreement.update({
      where: { id: params.id },
      data: { status: 'archived' }
    });
    return NextResponse.json({ agreement: updated });
  }

  if (action === 'setPositions') {
    if (existing.signedAt || existing.providerSignedAt) {
      return NextResponse.json({ error: 'LOCKED_AFTER_SIGNATURE' }, { status: 409 });
    }
    const raw = body.positions as unknown;
    if (raw !== null && typeof raw !== 'object') {
      return NextResponse.json({ error: 'INVALID_POSITIONS' }, { status: 400 });
    }
    console.log('[setPositions]', params.id, JSON.stringify(raw));
    const updated = await prisma.agreement.update({
      where: { id: params.id },
      data: { signaturePositions: raw as never }
    });
    console.log('[setPositions] saved', JSON.stringify(updated.signaturePositions));
    return NextResponse.json({ agreement: updated });
  }

  if (action === 'stamp') {
    if (
      !existing.providerSignatureDataUrl ||
      !existing.providerSignerName ||
      !existing.providerSignedAt ||
      !existing.signatureDataUrl ||
      !existing.signerName ||
      !existing.signedAt
    ) {
      return NextResponse.json({ error: 'NOT_FULLY_SIGNED' }, { status: 400 });
    }
    try {
      console.log('[stamp] agreement', params.id, 'positions=', JSON.stringify(existing.signaturePositions));
      const signedFileUrl = await stampSignedPdf({
        originalPdfUrl: existing.fileUrl,
        originalFileName: existing.fileName,
        title: existing.title,
        providerSignatureDataUrl: existing.providerSignatureDataUrl,
        providerSignerName: existing.providerSignerName,
        providerSignedAt: existing.providerSignedAt,
        clientSignatureDataUrl: existing.signatureDataUrl,
        clientSignerName: existing.signerName,
        clientSignedAt: existing.signedAt,
        positions: (existing.signaturePositions as SigPositions | null) ?? null
      });
      const updated = await prisma.agreement.update({ where: { id: params.id }, data: { signedFileUrl } });
      return NextResponse.json({ agreement: updated });
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : 'STAMP_FAILED' }, { status: 500 });
    }
  }

  if (action === 'reset') {
    // Reset is a dev-only aid; once both parties have signed we refuse.
    if (existing.signedAt && existing.providerSignedAt) {
      return NextResponse.json({ error: 'LOCKED_AFTER_SIGNATURE' }, { status: 409 });
    }
    const updated = await prisma.agreement.update({
      where: { id: params.id },
      data: {
        signatureDataUrl: null,
        signerName: null,
        signerEmail: null,
        signedAt: null,
        signedIp: null,
        signedUserAgent: null,
        signedFileUrl: null,
        status: existing.shareToken ? 'sent' : 'draft'
      }
    });
    return NextResponse.json({ agreement: updated });
  }

  // Metadata edit — locked once either party has signed; `notes` stays
  // editable because it's admin-only and never shown to the client.
  const fullyLocked = Boolean(existing.providerSignedAt || existing.signedAt);
  const data: Record<string, unknown> = {};
  for (const k of ['title', 'clientName', 'clientCompany', 'projectRef', 'notes'] as const) {
    if (typeof body[k] === 'string') {
      if (fullyLocked && k !== 'notes') {
        return NextResponse.json({ error: 'LOCKED_AFTER_SIGNATURE' }, { status: 409 });
      }
      data[k] = (body[k] as string).trim() || null;
    }
  }
  if (!Object.keys(data).length) {
    return NextResponse.json({ error: 'NO_FIELDS' }, { status: 400 });
  }
  const updated = await prisma.agreement.update({ where: { id: params.id }, data });
  return NextResponse.json({ agreement: updated });
}

// DELETE /api/admin/agreements/:id
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;
  if (!prisma) return NextResponse.json({ error: 'NO_DB' }, { status: 503 });

  await prisma.agreement.delete({ where: { id: params.id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}

export const runtime = 'nodejs';
