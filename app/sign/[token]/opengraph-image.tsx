import { ImageResponse } from 'next/og';
import { prisma } from '@/lib/prisma';

// WhatsApp / iMessage / Slack preview card for the share link.
// Deliberately on-brand: black ground, OTB diamond mark, yellow accent,
// project title + agreement/proposal label + client line.
// NOTE: Satori requires every div with multiple children to set an
// explicit `display`, so every wrapper below sets `display: 'flex'`.

export const runtime = 'nodejs';
export const alt = 'Outta The Box — Agreement';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image({ params }: { params: { token: string } }) {
  let title = 'Agreement';
  let subtitle = 'Awaiting Signature';
  let clientLine = '';
  try {
    if (prisma) {
      const row = await prisma.agreement.findUnique({ where: { shareToken: params.token } });
      if (row) {
        title = row.title;
        subtitle = row.kind === 'proposal' ? 'Proposal · View Only' : 'Awaiting Signature';
        clientLine = row.clientCompany
          ? `For ${row.clientName} · ${row.clientCompany}`
          : `For ${row.clientName}`;
      }
    }
  } catch {
    // Keep defaults on any lookup failure — the card still renders.
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#0D0D0D',
          padding: '72px 88px',
          fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace'
        }}
      >
        {/* Header row */}
        <div style={{ display: 'flex', alignItems: 'center', width: '100%' }}>
          <div
            style={{
              display: 'flex',
              width: 44,
              height: 44,
              background: '#FFFFFF',
              clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
              marginRight: 20
            }}
          />
          <div
            style={{
              display: 'flex',
              color: '#C8C8C8',
              fontSize: 22,
              letterSpacing: '0.24em',
              fontWeight: 700
            }}
          >
            OUTTA THE BOX
          </div>
          <div
            style={{
              display: 'flex',
              marginLeft: 'auto',
              color: '#FFE500',
              fontSize: 16,
              letterSpacing: '0.3em'
            }}
          >
            [ MODULE_05 ]
          </div>
        </div>

        {/* Title block */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              display: 'flex',
              color: '#FFE500',
              fontSize: 20,
              letterSpacing: '0.3em',
              fontWeight: 700,
              marginBottom: 28
            }}
          >
            [ {subtitle.toUpperCase()} ]
          </div>
          <div
            style={{
              display: 'flex',
              color: '#FFFFFF',
              fontSize: 84,
              fontWeight: 900,
              lineHeight: 1,
              letterSpacing: '-0.01em',
              textTransform: 'uppercase',
              marginBottom: clientLine ? 28 : 0
            }}
          >
            {title}
          </div>
          {clientLine ? (
            <div
              style={{
                display: 'flex',
                color: '#9A9A9A',
                fontSize: 26,
                letterSpacing: '0.04em'
              }}
            >
              {clientLine}
            </div>
          ) : null}
        </div>

        {/* Footer rule */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid #262626',
            paddingTop: 22,
            color: '#5A5A5A',
            fontSize: 16,
            letterSpacing: '0.24em',
            width: '100%'
          }}
        >
          <div style={{ display: 'flex' }}>SECURE SIGNING</div>
          <div style={{ display: 'flex' }}>outtathebox.design</div>
        </div>
      </div>
    ),
    { ...size }
  );
}
