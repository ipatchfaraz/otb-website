'use client';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';

type Agreement = {
  id: string;
  kind: 'agreement' | 'proposal';
  title: string;
  clientName: string;
  clientCompany: string | null;
  projectRef: string | null;
  fileUrl: string;
  fileName: string;
  status: string;
  signedAt: string | null;
  signerName: string | null;
  signatureDataUrl: string | null;
  providerSignerName: string | null;
  providerSignedAt: string | null;
  providerSignatureDataUrl: string | null;
};

export default function SignPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token as string;

  const [agreement, setAgreement] = useState<Agreement | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [signerName, setSignerName] = useState('');
  const [signerEmail, setSignerEmail] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/sign/${token}`);
        if (res.status === 404) {
          setNotFound(true);
          return;
        }
        const data = (await res.json()) as { agreement?: Agreement };
        if (data.agreement) {
          setAgreement(data.agreement);
          setSignerName(data.agreement.clientName ?? '');
          if (data.agreement.status === 'signed') setDone(true);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  if (loading) return <Screen><div style={msgStyle}>LOADING…</div></Screen>;
  if (notFound) return <Screen><div style={msgStyle}>This link is not valid, has been revoked, or has expired.</div></Screen>;
  if (!agreement) return <Screen><div style={msgStyle}>Unable to load document.</div></Screen>;

  return (
    <Screen>
      <header style={{ padding: '18px 24px', borderBottom: '1px solid #222', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 18, height: 18, background: '#fff', clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)' }} />
          <strong style={{ letterSpacing: '0.18em', fontSize: 11, color: '#C0C0C0' }}>OUTTA THE BOX</strong>
        </div>
        <div style={{ fontSize: 10, letterSpacing: '0.2em', color: '#666' }}>
          {agreement.kind === 'proposal' ? 'PROPOSAL / VIEW ONLY' : 'AGREEMENT / AWAITING SIGNATURE'}
        </div>
      </header>

      <section style={{ padding: '32px 24px 10px', maxWidth: 1100, margin: '0 auto', width: '100%' }}>
        <h1 style={{ fontSize: 'clamp(26px, 4vw, 40px)', margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: '0.01em', fontWeight: 900 }}>
          {agreement.title}
        </h1>
        <div style={{ fontSize: 12, color: '#999', letterSpacing: '0.1em' }}>
          For {agreement.clientName}{agreement.clientCompany ? ` · ${agreement.clientCompany}` : ''}
        </div>
      </section>

      <section style={{ padding: '18px 24px 40px', maxWidth: 1100, margin: '0 auto', width: '100%' }}>
        {/* Document — A4 aspect, action bar on top. Mobile Safari can't
            render PDFs in an iframe, so give it a prominent "VIEW PDF"
            card instead of an empty black box. */}
        <div style={{ border: '1px solid #222', background: '#0A0A0A', marginBottom: 24 }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid #222', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 10, letterSpacing: '0.2em', color: '#888', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{agreement.fileName}</div>
            <div style={{ display: 'flex', gap: 10 }}>
              <a href={agreement.fileUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 10, letterSpacing: '0.18em', color: '#FFE500', textDecoration: 'none', border: '1px solid #3A3300', padding: '8px 12px' }}>
                OPEN ↗
              </a>
              <a href={agreement.fileUrl} download={agreement.fileName} style={{ fontSize: 10, letterSpacing: '0.18em', color: '#C0C0C0', textDecoration: 'none', border: '1px solid #2A2A2A', padding: '8px 12px' }}>
                DOWNLOAD
              </a>
            </div>
          </div>
          <PdfEmbed url={agreement.fileUrl} name={agreement.fileName} />
        </div>

        {/* Provider (OTB) countersignature — shown BEFORE the client
            signing panel so the client sees it's already signed on our
            end before they sign. */}
        {agreement.providerSignatureDataUrl && agreement.providerSignerName && (
          <div style={{ border: '1px solid #222', background: '#0A0A0A', padding: 18, marginBottom: 24 }}>
            <div style={{ fontSize: 10, letterSpacing: '0.22em', color: '#999', marginBottom: 10 }}>SIGNED BY SERVICE PROVIDER</div>
            <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ background: '#fff', padding: 8, maxWidth: 260 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={agreement.providerSignatureDataUrl} alt="provider signature" style={{ width: '100%', display: 'block' }} />
              </div>
              <div style={{ fontSize: 13, color: '#C0C0C0', lineHeight: 1.6 }}>
                <strong style={{ color: '#fff' }}>{agreement.providerSignerName}</strong><br />
                <span style={{ color: '#888', fontSize: 11 }}>
                  Outta The Box · {agreement.providerSignedAt ? new Date(agreement.providerSignedAt).toLocaleString() : ''}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Signed view */}
        {done && agreement.signatureDataUrl ? (
          <div style={{ border: '1px solid #26402A', background: 'rgba(59,209,111,0.06)', padding: 24 }}>
            <div style={{ color: '#3BD16F', fontSize: 11, letterSpacing: '0.22em', marginBottom: 10 }}>✓ SIGNED</div>
            <div style={{ fontSize: 14, color: '#C0C0C0', lineHeight: 1.6 }}>
              Signed by <strong style={{ color: '#fff' }}>{agreement.signerName}</strong> on{' '}
              {agreement.signedAt ? new Date(agreement.signedAt).toLocaleString() : '—'}.
            </div>
            <div style={{ marginTop: 14, background: '#fff', padding: 10, maxWidth: 440 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={agreement.signatureDataUrl} alt="signature" style={{ width: '100%', display: 'block' }} />
            </div>
            <p style={{ color: '#888', fontSize: 12, marginTop: 14, lineHeight: 1.6 }}>
              A copy is on file with Outta The Box. You can close this tab — we’ll be in touch.
            </p>
          </div>
        ) : agreement.kind === 'proposal' ? (
          <div style={{ border: '1px solid #222', background: '#0A0A0A', padding: 22 }}>
            <div style={{ fontSize: 11, letterSpacing: '0.22em', color: '#888' }}>PROPOSAL / VIEW ONLY</div>
            <div style={{ marginTop: 10, color: '#C0C0C0', fontSize: 14 }}>
              This document is shared for your review. No signature is needed here.
            </div>
          </div>
        ) : (
          <SignForm
            busy={busy}
            err={err}
            signerName={signerName}
            setSignerName={setSignerName}
            signerEmail={signerEmail}
            setSignerEmail={setSignerEmail}
            agree={agree}
            setAgree={setAgree}
            onSubmit={async (signatureDataUrl) => {
              setBusy(true); setErr(null);
              try {
                const res = await fetch(`/api/sign/${token}`, {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({ signerName, signerEmail, signatureDataUrl, agree })
                });
                const data = (await res.json()) as { ok?: boolean; error?: string };
                if (!res.ok || !data.ok) throw new Error(data.error ?? 'FAILED');
                // Refresh with the signed-view.
                const refreshed = await fetch(`/api/sign/${token}`);
                const rd = (await refreshed.json()) as { agreement?: Agreement };
                if (rd.agreement) setAgreement(rd.agreement);
                setDone(true);
              } catch (e) {
                setErr(e instanceof Error ? friendly(e.message) : 'Something went wrong. Try again.');
              } finally {
                setBusy(false);
              }
            }}
          />
        )}
      </section>

      <footer style={{ padding: '18px 24px', borderTop: '1px solid #222', textAlign: 'center', fontSize: 10, letterSpacing: '0.2em', color: '#555' }}>
        SECURE SIGNING · OUTTA THE BOX
      </footer>
    </Screen>
  );
}

function SignForm(props: {
  busy: boolean;
  err: string | null;
  signerName: string;
  setSignerName: (v: string) => void;
  signerEmail: string;
  setSignerEmail: (v: string) => void;
  agree: boolean;
  setAgree: (v: boolean) => void;
  onSubmit: (signatureDataUrl: string) => void | Promise<void>;
}) {
  const { busy, err, signerName, setSignerName, signerEmail, setSignerEmail, agree, setAgree, onSubmit } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const hasInkRef = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    // Size the backing store to 2x the CSS size for crisp lines.
    const resize = () => {
      const rect = c.getBoundingClientRect();
      c.width = rect.width * 2;
      c.height = rect.height * 2;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.scale(2, 2);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#111';
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
      }
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function start(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    const c = canvasRef.current!;
    c.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastRef.current = pos(e);
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const c = canvasRef.current!;
    const ctx = c.getContext('2d');
    if (!ctx || !lastRef.current) return;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(lastRef.current.x, lastRef.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lastRef.current = p;
    if (!hasInkRef.current) { hasInkRef.current = true; setHasInk(true); }
  }
  function end() {
    drawingRef.current = false;
    lastRef.current = null;
  }
  function clearCanvas() {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    hasInkRef.current = false;
    setHasInk(false);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const c = canvasRef.current;
    if (!c || !hasInk) return;
    const dataUrl = c.toDataURL('image/png');
    void onSubmit(dataUrl);
  }

  const inputStyle: React.CSSProperties = {
    background: '#0A0A0A',
    border: '1px solid #2A2A2A',
    color: '#fff',
    padding: '10px 12px',
    fontSize: 14,
    width: '100%',
    fontFamily: 'inherit'
  };
  const labelStyle: React.CSSProperties = { fontSize: 10, letterSpacing: '0.2em', color: '#888', textTransform: 'uppercase', marginBottom: 6 };

  return (
    <form onSubmit={submit} style={{ border: '1px solid #222', background: '#0A0A0A', padding: 22 }}>
      <div style={{ fontSize: 11, letterSpacing: '0.22em', color: '#FFE500', marginBottom: 14 }}>SIGN THIS AGREEMENT</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        <div>
          <div style={labelStyle}>Your Full Name</div>
          <input value={signerName} onChange={(e) => setSignerName(e.target.value)} placeholder="Yemin Sajid" style={inputStyle} />
        </div>
        <div>
          <div style={labelStyle}>Email (optional)</div>
          <input value={signerEmail} onChange={(e) => setSignerEmail(e.target.value)} type="email" placeholder="you@example.com" style={inputStyle} />
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        <div style={labelStyle}>Sign Below (use mouse, trackpad, or finger)</div>
        <div style={{ background: '#fff', border: '1px solid #2A2A2A', position: 'relative' }}>
          <canvas
            ref={canvasRef}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onPointerLeave={end}
            style={{ display: 'block', width: '100%', height: 180, touchAction: 'none', cursor: 'crosshair' }}
          />
          {!hasInk && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', color: '#BBB', fontSize: 13, fontStyle: 'italic' }}>
              Draw your signature here
            </div>
          )}
        </div>
        <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" onClick={clearCanvas} style={btnGhost}>CLEAR</button>
          <span style={{ fontSize: 11, color: '#666' }}>{hasInk ? '✓ Signature captured' : 'Awaiting signature'}</span>
        </div>
      </div>

      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginTop: 20, fontSize: 13, color: '#C0C0C0', lineHeight: 1.6, cursor: 'pointer' }}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 3, accentColor: '#FFE500' }} />
        <span>
          I have read the agreement above and I agree to be legally bound by its terms. I understand my drawn signature carries the same intent as a handwritten one.
        </span>
      </label>

      {err && <div style={{ color: '#E5484D', fontSize: 12, marginTop: 12 }}>{err}</div>}

      <button
        type="submit"
        disabled={busy || !hasInk || !agree || !signerName.trim()}
        style={{
          marginTop: 20,
          background: busy || !hasInk || !agree || !signerName.trim() ? '#333' : '#FFE500',
          color: busy || !hasInk || !agree || !signerName.trim() ? '#777' : '#000',
          border: 'none',
          padding: '14px 28px',
          fontSize: 12,
          letterSpacing: '0.24em',
          cursor: busy ? 'wait' : hasInk && agree && signerName.trim() ? 'pointer' : 'not-allowed',
          fontWeight: 700,
          textTransform: 'uppercase',
          width: '100%',
          fontFamily: 'inherit'
        }}
      >
        {busy ? 'SUBMITTING…' : 'SIGN & SUBMIT'}
      </button>
    </form>
  );
}

function PdfEmbed({ url, name }: { url: string; name: string }) {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    // iOS Safari + most mobile browsers refuse to render application/pdf
    // inside an iframe; they show an empty box. Detect and show a card
    // with a big tap-to-open button instead.
    const ua = navigator.userAgent;
    setIsMobile(/iPhone|iPad|iPod|Android/i.test(ua));
  }, []);
  if (isMobile) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          display: 'block',
          padding: '40px 20px',
          background: '#1A1A1A',
          color: '#FFE500',
          textDecoration: 'none',
          textAlign: 'center',
          fontSize: 13,
          letterSpacing: '0.18em'
        }}
      >
        <div style={{ fontSize: 42, marginBottom: 10, color: '#FFE500' }}>⇪</div>
        <div style={{ fontWeight: 700 }}>TAP TO VIEW PDF</div>
        <div style={{ color: '#888', fontSize: 11, marginTop: 8, letterSpacing: '0.1em' }}>{name}</div>
        <div style={{ color: '#555', fontSize: 10, marginTop: 20, letterSpacing: '0.1em' }}>opens in your PDF viewer</div>
      </a>
    );
  }
  // Desktop: inline iframe with A4-ish aspect ratio.
  return (
    <div style={{ background: '#1A1A1A', aspectRatio: '1 / 1.414', maxHeight: 'min(85vh, 1100px)' }}>
      <iframe
        src={`${url}#view=FitH`}
        title={name}
        style={{ width: '100%', height: '100%', border: 'none', background: '#1A1A1A' }}
      />
    </div>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      minHeight: '100vh',
      background: '#0D0D0D',
      color: '#ECECEC',
      fontFamily: 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace',
      display: 'flex',
      flexDirection: 'column'
    }}>
      {children}
    </div>
  );
}

const msgStyle: React.CSSProperties = {
  margin: 'auto', padding: 40, textAlign: 'center', color: '#888', fontSize: 14, letterSpacing: '0.05em', maxWidth: 480
};
const btnGhost: React.CSSProperties = {
  background: 'transparent',
  color: '#888',
  border: '1px solid #2A2A2A',
  padding: '8px 14px',
  fontSize: 10,
  letterSpacing: '0.2em',
  cursor: 'pointer',
  textTransform: 'uppercase',
  fontFamily: 'inherit'
};

function friendly(code: string) {
  const map: Record<string, string> = {
    MISSING_NAME: 'Please type your full name.',
    MISSING_SIGNATURE: 'Please draw your signature.',
    MUST_AGREE: 'You need to tick the agreement box first.',
    ALREADY_SIGNED: 'This agreement has already been signed.',
    NOT_SIGNABLE: 'This document is view-only.',
    NOT_FOUND: 'This link is no longer valid.'
  };
  return map[code] ?? 'Something went wrong. Please try again.';
}
