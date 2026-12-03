import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';

// Server-side metadata for the client-side sign page, so WhatsApp /
// iMessage / Slack / Twitter card previews pick up a readable title,
// description and the branded OG image from opengraph-image.tsx.

export async function generateMetadata(
  { params }: { params: { token: string } }
): Promise<Metadata> {
  let title = 'Agreement · Outta The Box';
  let description = 'A document shared by Outta The Box awaits your signature.';
  try {
    if (prisma) {
      const row = await prisma.agreement.findUnique({ where: { shareToken: params.token } });
      if (row) {
        const kindLabel = row.kind === 'proposal' ? 'Proposal' : 'Agreement';
        title = `${row.title} — ${kindLabel} · Outta The Box`;
        description = row.clientCompany
          ? `${kindLabel} for ${row.clientName} (${row.clientCompany}). Open to review and sign.`
          : `${kindLabel} for ${row.clientName}. Open to review and sign.`;
      }
    }
  } catch {
    // keep defaults
  }
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      siteName: 'Outta The Box'
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description
    },
    robots: { index: false, follow: false }
  };
}

export default function SignLayout({ children }: { children: React.ReactNode }) {
  return children;
}
