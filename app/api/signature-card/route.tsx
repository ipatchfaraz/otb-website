import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';
import { headers } from 'next/headers';

// Generates a branded PNG email signature card.
// Usage: /api/signature-card?name=Muhammed Faraz Faizal&role=Co-Founder %26 CBO
// Retina-ready: 1200x340 px @ 2x density (display size 600x170).

export const runtime = 'nodejs';

async function fetchAssetAsDataUri(origin: string, pathname: string): Promise<string> {
  const res = await fetch(`${origin}${pathname}`, { cache: 'force-cache' });
  if (!res.ok) throw new Error(`Asset fetch failed: ${pathname} → ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return `data:image/png;base64,${buf.toString('base64')}`;
}

async function loadGoogleFont(family: string, weight: number): Promise<ArrayBuffer> {
  const q = new URLSearchParams({ family: `${family}:wght@${weight}` });
  const css = await (await fetch(`https://fonts.googleapis.com/css2?${q}`)).text();
  const m = css.match(/src: url\((https:\/\/[^)]+)\) format\('(?:opentype|truetype)'\)/);
  if (!m) throw new Error(`no font for ${family}`);
  const res = await fetch(m[1]);
  if (!res.ok) throw new Error(`font fetch ${res.status}`);
  return res.arrayBuffer();
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const name = url.searchParams.get('name') ?? 'Muhammed Faraz Faizal';
  const role = url.searchParams.get('role') ?? 'Co-Founder · CBO';
  const site = url.searchParams.get('site') ?? 'outtathebox.design';

  const h = await headers();
  const host = h.get('host') ?? 'www.outtathebox.design';
  const proto = h.get('x-forwarded-proto') ?? 'https';
  const origin = `${proto}://${host}`;

  const [logomark, chakra700, mono500, mono400] = await Promise.all([
    fetchAssetAsDataUri(origin, '/assets/otb-logomark-256.png'),
    loadGoogleFont('Chakra Petch', 700),
    loadGoogleFont('JetBrains Mono', 500),
    loadGoogleFont('JetBrains Mono', 400)
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          background: '#0D0D0D',
          fontFamily: 'JetBrains Mono'
        }}
      >
        {/* Left yellow bar */}
        <div style={{ display: 'flex', width: 12, background: '#FFE500', height: '100%' }} />

        {/* Logomark */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px 0 32px' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logomark} width={160} height={160} alt="OTB" />
        </div>

        {/* Divider */}
        <div style={{ display: 'flex', width: 1, background: '#2A2A2A', margin: '48px 0' }} />

        {/* Text block */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 36px', flex: 1 }}>
          <div
            style={{
              display: 'flex',
              color: '#FFE500',
              fontSize: 22,
              letterSpacing: '0.3em',
              fontFamily: 'JetBrains Mono',
              fontWeight: 500,
              marginBottom: 18
            }}
          >
            OUTTA THE BOX
          </div>
          <div
            style={{
              display: 'flex',
              color: '#FFFFFF',
              fontSize: 54,
              letterSpacing: '-0.015em',
              fontFamily: 'Chakra Petch',
              fontWeight: 700,
              marginBottom: 14,
              lineHeight: 1
            }}
          >
            {name}
          </div>
          <div
            style={{
              display: 'flex',
              color: '#8A8A8A',
              fontSize: 22,
              letterSpacing: '0.22em',
              fontFamily: 'JetBrains Mono',
              fontWeight: 500,
              textTransform: 'uppercase',
              marginBottom: 18
            }}
          >
            {role}
          </div>
          <div
            style={{
              display: 'flex',
              color: '#C0C0C0',
              fontSize: 22,
              letterSpacing: '0.06em',
              fontFamily: 'JetBrains Mono',
              fontWeight: 400
            }}
          >
            {site}
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 340,
      fonts: [
        { name: 'Chakra Petch', data: chakra700, weight: 700, style: 'normal' },
        { name: 'JetBrains Mono', data: mono500, weight: 500, style: 'normal' },
        { name: 'JetBrains Mono', data: mono400, weight: 400, style: 'normal' }
      ]
    }
  );
}
