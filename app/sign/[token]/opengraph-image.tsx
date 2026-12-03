import { ImageResponse } from 'next/og';
import { prisma } from '@/lib/prisma';
import { headers } from 'next/headers';

// WhatsApp / iMessage / Slack preview card for the share link. Loads
// the real OTB logomark SVG and Chakra Petch (brand display font) so
// the card looks exactly like the site.

export const runtime = 'nodejs';
export const alt = 'Outta The Box — Agreement';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// --- brand assets loaded at render time ---

async function fetchAssetAsDataUri(origin: string, pathname: string): Promise<string> {
  const res = await fetch(`${origin}${pathname}`, { cache: 'force-cache' });
  if (!res.ok) throw new Error(`Asset fetch failed: ${pathname} → ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return `data:image/png;base64,${buf.toString('base64')}`;
}

// Google Fonts returns woff2 with a modern UA, which Satori doesn't
// parse — without any UA it returns TTF, which Satori does. Keep the
// request UA-less on purpose.
async function loadGoogleFont(family: string, weight: number, sampleText?: string): Promise<ArrayBuffer> {
  const params = new URLSearchParams();
  params.set('family', `${family}:wght@${weight}`);
  if (sampleText) params.set('text', sampleText);
  const css = await (await fetch(`https://fonts.googleapis.com/css2?${params.toString()}`)).text();
  const match = css.match(/src: url\((https:\/\/[^)]+)\) format\('(?:opentype|truetype)'\)/);
  if (!match) throw new Error(`Could not extract font URL for ${family}`);
  const fontRes = await fetch(match[1]);
  if (!fontRes.ok) throw new Error(`Font fetch failed: ${fontRes.status}`);
  return fontRes.arrayBuffer();
}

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
    // keep defaults
  }

  // Resolve the site origin from the request headers so we can fetch
  // our own public assets (which aren't bundled into the lambda).
  const h = await headers();
  const host = h.get('host') ?? 'www.outtathebox.design';
  const proto = h.get('x-forwarded-proto') ?? 'https';
  const origin = `${proto}://${host}`;

  const [logomark, wordmark, chakra700, mono500] = await Promise.all([
    fetchAssetAsDataUri(origin, '/assets/otb-logomark-256.png'),
    fetchAssetAsDataUri(origin, '/assets/otb-wordmark-820.png'),
    loadGoogleFont('Chakra Petch', 700),
    loadGoogleFont('JetBrains Mono', 500)
  ]);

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
          fontFamily: 'JetBrains Mono'
        }}
      >
        {/* Header row — real logomark + wordmark */}
        <div style={{ display: 'flex', alignItems: 'center', width: '100%' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logomark} width={56} height={56} alt="OTB" style={{ marginRight: 18 }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={wordmark} width={210} height={84} alt="Outta The Box" />
          <div
            style={{
              display: 'flex',
              marginLeft: 'auto',
              color: '#FFE500',
              fontSize: 16,
              letterSpacing: '0.3em',
              fontFamily: 'JetBrains Mono'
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
              fontSize: 22,
              letterSpacing: '0.3em',
              fontFamily: 'JetBrains Mono',
              fontWeight: 500,
              marginBottom: 28
            }}
          >
            [ {subtitle.toUpperCase()} ]
          </div>
          <div
            style={{
              display: 'flex',
              color: '#FFFFFF',
              fontSize: title.length > 24 ? 86 : 108,
              lineHeight: 0.95,
              letterSpacing: '-0.015em',
              textTransform: 'uppercase',
              fontFamily: 'Chakra Petch',
              fontWeight: 700,
              marginBottom: clientLine ? 32 : 0
            }}
          >
            {title}
          </div>
          {clientLine ? (
            <div
              style={{
                display: 'flex',
                color: '#9A9A9A',
                fontSize: 24,
                letterSpacing: '0.04em',
                fontFamily: 'JetBrains Mono',
                fontWeight: 500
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
            fontFamily: 'JetBrains Mono',
            width: '100%'
          }}
        >
          <div style={{ display: 'flex' }}>SECURE SIGNING</div>
          <div style={{ display: 'flex' }}>outtathebox.design</div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Chakra Petch', data: chakra700, weight: 700, style: 'normal' },
        { name: 'JetBrains Mono', data: mono500, weight: 500, style: 'normal' }
      ]
    }
  );
}
