import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/require-admin';

// GET /api/admin/agreements → list all agreements/proposals, newest first.
// POST /api/admin/agreements → create a new row from an already-uploaded PDF
// body: { kind, title, clientName, clientCompany?, projectRef?, fileUrl, fileName, notes? }
export async function GET() {
  const unauth = await requireAdmin();
  if (unauth) return unauth;
  if (!prisma) return NextResponse.json({ error: 'NO_DB' }, { status: 503 });

  const rows = await prisma.agreement.findMany({
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      kind: true,
      title: true,
      clientName: true,
      clientCompany: true,
      projectRef: true,
      fileName: true,
      fileUrl: true,
      shareToken: true,
      status: true,
      signerName: true,
      signedAt: true,
      firstViewedAt: true,
      lastViewedAt: true,
      viewCount: true,
      createdAt: true,
      updatedAt: true
    }
  });
  return NextResponse.json({ agreements: rows });
}

export async function POST(req: NextRequest) {
  const unauth = await requireAdmin();
  if (unauth) return unauth;
  if (!prisma) return NextResponse.json({ error: 'NO_DB' }, { status: 503 });

  let body: {
    kind?: string;
    title?: string;
    clientName?: string;
    clientCompany?: string;
    projectRef?: string;
    fileUrl?: string;
    fileName?: string;
    notes?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }
  const { kind, title, clientName, clientCompany, projectRef, fileUrl, fileName, notes } = body;
  if (!title?.trim() || !clientName?.trim() || !fileUrl || !fileName) {
    return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
  }
  const resolvedKind = kind === 'proposal' ? 'proposal' : 'agreement';

  const row = await prisma.agreement.create({
    data: {
      kind: resolvedKind,
      title: title.trim(),
      clientName: clientName.trim(),
      clientCompany: clientCompany?.trim() || null,
      projectRef: projectRef?.trim() || null,
      fileUrl,
      fileName,
      notes: notes?.trim() || null,
      status: 'draft'
    }
  });
  return NextResponse.json({ agreement: row });
}

export const runtime = 'nodejs';
