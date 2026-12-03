'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import AdminHeader from '@/components/AdminHeader';
import PdfCoverPreview from '@/components/PdfCoverPreview';
import PdfZonePlacer, { type SigPositions } from '@/components/PdfZonePlacer';
import { colors, fonts } from '@/lib/tokens';

type Agreement = {
  id: string;
  kind: 'agreement' | 'proposal';
  title: string;
  clientName: string;
  clientCompany: string | null;
  projectRef: string | null;
  fileUrl: string;
  fileName: string;
  signedFileUrl: string | null;
  signaturePositions: SigPositions | null;
  shareToken: string | null;
  status: string;
  signatureDataUrl: string | null;
  signerName: string | null;
  signerEmail: string | null;
  signedAt: string | null;
  signedIp: string | null;
  signedUserAgent: string | null;
  firstViewedAt: string | null;
  lastViewedAt: string | null;
  viewCount: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  providerSignerName: string | null;
  providerSignedAt: string | null;
  providerSignatureDataUrl: string | null;
};

export default function AgreementDetail() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id as string;

  const [row, setRow] = useState<Agreement | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void load();
  }, [id]);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/agreements/${id}`);
      const data = (await res.json()) as { agreement?: Agreement; error?: string };
      if (!res.ok || !data.agreement) throw new Error(data.error ?? 'NOT_FOUND');
      setRow(data.agreement);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'LOAD_FAILED');
    } finally {
      setLoading(false);
    }
  }

  async function doAction(action: 'share' | 'revoke' | 'archive' | 'reset' | 'stamp') {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/agreements/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action })
      });
      if (!res.ok) throw new Error('ACTION_FAILED');
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'ACTION_FAILED');
    } finally {
      setBusy(false);
    }
  }

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteTypeIn, setDeleteTypeIn] = useState('');
  async function doDelete() {
    if (!row) return;
    setBusy(true);
    const res = await fetch(`/api/admin/agreements/${id}`, { method: 'DELETE' });
    if (res.ok) router.push('/admin/agreements');
    else { setBusy(false); setErr('DELETE_FAILED'); }
  }

  if (loading) return <Shell><Spinner /></Shell>;
  if (err || !row) return <Shell><div style={{ color: '#E5484D', padding: 40, fontFamily: fonts.mono }}>{err ?? 'NOT FOUND'}</div></Shell>;

  const shareUrl = row.shareToken
    ? (typeof window !== 'undefined' ? `${window.location.origin}/sign/${row.shareToken}` : `/sign/${row.shareToken}`)
    : null;

  return (
    <Shell>
      <section style={{ padding: '40px 40px 20px 40px', maxWidth: 1180, width: '100%', margin: '0 auto' }}>
        <Link href="/admin/agreements" style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.2em', color: '#888', textDecoration: 'none' }}>
          ← BACK TO ALL
        </Link>
        <h1 style={{ fontFamily: fonts.display, fontSize: 'clamp(26px, 4vw, 42px)', margin: '16px 0 6px', textTransform: 'uppercase', lineHeight: 1.05 }}>
          {row.title}
        </h1>
        <div style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: '0.18em', color: '#8A8A8A', textTransform: 'uppercase' }}>
          {row.kind} · {row.clientName}{row.clientCompany ? ` · ${row.clientCompany}` : ''}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginTop: 24 }}>
          <StatCard label="STATUS" value={row.status.toUpperCase()} tint={row.status === 'signed' ? colors.green : row.status === 'viewed' ? colors.yellow : '#888'} />
          <StatCard label="VIEWS" value={String(row.viewCount)} sub={row.lastViewedAt ? `Last ${new Date(row.lastViewedAt).toLocaleString()}` : 'Not viewed'} />
          <StatCard label="SIGNED" value={row.signedAt ? new Date(row.signedAt).toLocaleDateString() : '—'} sub={row.signerName ?? undefined} />
          <StatCard label="UPDATED" value={new Date(row.updatedAt).toLocaleDateString()} />
        </div>

        {/* Signature-zone placement — tap on the PDF pages to set where
            each party's signature will be stamped. */}
        {row.kind === 'agreement' && (
          <ZonePlacerBlock row={row} onDone={load} />
        )}

        {/* Provider signature — OTB signs BEFORE sharing with the client. */}
        {row.kind === 'agreement' && (
          <ProviderSignBlock row={row} onDone={load} />
        )}

        {/* Share bar */}
        <div style={{ border: '1px solid #2A2A2A', background: '#0A0A0A', marginTop: 20, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.2em', color: colors.yellow }}>SHARE WITH CLIENT</div>
          {row.kind === 'agreement' && !row.providerSignedAt && (
            <div style={{ fontFamily: fonts.mono, fontSize: 11, color: '#E5D23A', lineHeight: 1.6 }}>
              ⚠ Tip: sign as the service provider above before sharing — so the client sees it countersigned.
            </div>
          )}
          {shareUrl ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <code style={{ flex: '1 1 320px', background: '#000', border: '1px solid #2A2A2A', padding: '10px 12px', fontFamily: fonts.mono, fontSize: 12, color: '#D0D0D0', wordBreak: 'break-all' }}>
                {shareUrl}
              </code>
              <button
                onClick={async () => { await navigator.clipboard.writeText(shareUrl); setCopied(true); setTimeout(() => setCopied(false), 1400); }}
                style={btnYellow}
              >
                {copied ? 'COPIED ✓' : 'COPY LINK'}
              </button>
              <button onClick={() => doAction('revoke')} disabled={busy} style={btnGhost}>REVOKE</button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ color: '#888', fontFamily: fonts.mono, fontSize: 12 }}>No link yet.</span>
              <button onClick={() => doAction('share')} disabled={busy} style={btnYellow}>
                GENERATE SHARE LINK
              </button>
            </div>
          )}
        </div>

        {/* PDF preview + signature panel — stacks on narrow screens so
            the preview isn't crushed to a tiny column on mobile. */}
        <div className="otb-detail-grid" style={{ marginTop: 20 }}>
          <div style={{ border: '1px solid #2A2A2A', background: '#0A0A0A' }}>
            <div style={{ padding: '10px 14px', borderBottom: '1px solid #2A2A2A', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.2em', color: '#888' }}>DOCUMENT</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <a href={row.fileUrl} target="_blank" rel="noopener noreferrer" style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.18em', color: colors.yellow, textDecoration: 'none', border: '1px solid #3A3300', padding: '6px 10px' }}>
                  OPEN ↗
                </a>
                <a href={row.fileUrl} download={row.fileName} style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.18em', color: '#C0C0C0', textDecoration: 'none', border: '1px solid #2A2A2A', padding: '6px 10px' }}>
                  DOWNLOAD
                </a>
              </div>
            </div>
            <PdfCoverPreview url={row.fileUrl} fileName={row.fileName} buttonLabel="OPEN FULL AGREEMENT" />
          </div>

          <div style={{ border: '1px solid #2A2A2A', background: '#0A0A0A', padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.2em', color: colors.yellow }}>SIGNATURE RECORD</div>
            {row.status === 'signed' && row.signatureDataUrl ? (
              <>
                <div style={{ background: '#fff', padding: 10 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={row.signatureDataUrl} alt="signature" style={{ width: '100%', display: 'block' }} />
                </div>
                <div style={{ fontFamily: fonts.mono, fontSize: 11, color: '#C0C0C0', lineHeight: 1.7 }}>
                  <div><span style={{ color: '#666' }}>Signer</span><br />{row.signerName}</div>
                  {row.signerEmail && <div style={{ marginTop: 8 }}><span style={{ color: '#666' }}>Email</span><br />{row.signerEmail}</div>}
                  <div style={{ marginTop: 8 }}><span style={{ color: '#666' }}>Signed at</span><br />{row.signedAt ? new Date(row.signedAt).toLocaleString() : '—'}</div>
                  <div style={{ marginTop: 8 }}><span style={{ color: '#666' }}>IP</span><br />{row.signedIp ?? '—'}</div>
                  {row.signedUserAgent && <div style={{ marginTop: 8, wordBreak: 'break-all', fontSize: 10 }}><span style={{ color: '#666' }}>User agent</span><br />{row.signedUserAgent}</div>}
                </div>
                {!row.providerSignedAt && (
                  <button onClick={() => doAction('reset')} disabled={busy} style={btnGhost}>RESET CLIENT SIGNATURE</button>
                )}
                {row.providerSignedAt && (
                  <div style={{ fontFamily: fonts.mono, fontSize: 10, color: '#666', borderTop: '1px solid #2A2A2A', paddingTop: 10 }}>
                    🔒 Both parties have signed — signature record is locked.
                  </div>
                )}
              </>
            ) : row.kind === 'proposal' ? (
              <div style={{ fontFamily: fonts.mono, fontSize: 12, color: '#888', lineHeight: 1.6 }}>
                This is a <strong style={{ color: '#fff' }}>proposal</strong> — view-only. No signature is collected.
              </div>
            ) : (
              <div style={{ fontFamily: fonts.mono, fontSize: 12, color: '#888', lineHeight: 1.6 }}>
                Not signed yet. Share the link above; once the client signs on their device the signature will land here.
              </div>
            )}

            {row.notes && (
              <div style={{ marginTop: 10, borderTop: '1px solid #2A2A2A', paddingTop: 12 }}>
                <div style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.2em', color: '#666', marginBottom: 6 }}>INTERNAL NOTES</div>
                <div style={{ fontFamily: fonts.body, fontSize: 13, color: '#C0C0C0', whiteSpace: 'pre-wrap' }}>{row.notes}</div>
              </div>
            )}
          </div>
        </div>

        <div style={{ marginTop: 22, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {row.signedFileUrl && (
            <a href={row.signedFileUrl} download style={{ ...btnYellow, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
              DOWNLOAD SIGNED PDF ↓
            </a>
          )}
          {row.status === 'signed' && row.providerSignedAt && (
            <button onClick={() => doAction('stamp')} disabled={busy} style={row.signedFileUrl ? btnGhost : btnYellow}>
              {row.signedFileUrl ? 'REGENERATE SIGNED PDF' : 'GENERATE SIGNED PDF'}
            </button>
          )}
          <button onClick={() => doAction('archive')} disabled={busy || row.status === 'archived'} style={btnGhost}>ARCHIVE</button>
          <button onClick={() => setConfirmDelete(true)} disabled={busy} style={{ ...btnGhost, color: '#E5484D', borderColor: '#3A2020' }}>DELETE</button>
        </div>

        {confirmDelete && (
          <div style={{
            marginTop: 16,
            padding: 18,
            background: 'rgba(229,72,77,0.06)',
            border: '1px solid #3A2020',
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}>
            <div style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: '0.22em', color: '#E5484D' }}>⚠ CONFIRM DELETION</div>
            <div style={{ fontFamily: fonts.body, fontSize: 13, color: '#D0D0D0', lineHeight: 1.6 }}>
              This permanently deletes the agreement, the uploaded PDF, the signed PDF, and all signature audit records. <strong>This cannot be undone.</strong>
            </div>
            <div style={{ fontFamily: fonts.mono, fontSize: 11, color: '#888' }}>
              Type the agreement title to confirm:
            </div>
            <div style={{ fontFamily: fonts.mono, fontSize: 11, color: '#C0C0C0', background: '#000', border: '1px solid #2A2A2A', padding: '8px 10px', userSelect: 'all' }}>{row.title}</div>
            <input
              value={deleteTypeIn}
              onChange={(e) => setDeleteTypeIn(e.target.value)}
              placeholder="Type title exactly"
              style={{ background: '#000', border: '1px solid #2A2A2A', color: '#fff', padding: '10px 12px', fontSize: 14, fontFamily: 'inherit' }}
            />
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                onClick={doDelete}
                disabled={busy || deleteTypeIn.trim() !== row.title.trim()}
                style={{
                  background: deleteTypeIn.trim() === row.title.trim() ? '#E5484D' : '#2A1515',
                  color: deleteTypeIn.trim() === row.title.trim() ? '#fff' : '#664040',
                  border: 'none',
                  padding: '11px 20px',
                  fontFamily: fonts.mono,
                  fontSize: 11,
                  letterSpacing: '0.22em',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  cursor: deleteTypeIn.trim() === row.title.trim() ? 'pointer' : 'not-allowed'
                }}
              >
                DELETE PERMANENTLY
              </button>
              <button onClick={() => { setConfirmDelete(false); setDeleteTypeIn(''); }} disabled={busy} style={btnGhost}>
                CANCEL
              </button>
            </div>
          </div>
        )}
      </section>
      <style jsx global>{`
        .otb-detail-grid {
          display: grid;
          gap: 20px;
          grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
        }
        @media (max-width: 860px) {
          .otb-detail-grid { grid-template-columns: 1fr; }
        }
      `}</style>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <AdminHeader />
      {children}
    </div>
  );
}
function Spinner() {
  return <div style={{ padding: 40, fontFamily: fonts.mono, fontSize: 11, color: '#666' }}>LOADING…</div>;
}
function StatCard({ label, value, sub, tint }: { label: string; value: string; sub?: string; tint?: string }) {
  return (
    <div style={{ border: '1px solid #2A2A2A', background: '#0A0A0A', padding: 16 }}>
      <div style={{ fontFamily: fonts.mono, fontSize: 9, letterSpacing: '0.22em', color: '#666', marginBottom: 8 }}>{label}</div>
      <div style={{ fontFamily: fonts.display, fontSize: 22, color: tint ?? '#fff', letterSpacing: '0.02em' }}>{value}</div>
      {sub && <div style={{ fontFamily: fonts.mono, fontSize: 10, color: '#777', marginTop: 6 }}>{sub}</div>}
    </div>
  );
}

function ZonePlacerBlock({ row, onDone }: { row: Agreement; onDone: () => void | Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const positions: SigPositions = row.signaturePositions ?? {};
  const locked = Boolean(row.providerSignedAt || row.signedAt);
  async function save(next: SigPositions) {
    if (locked) return;
    setBusy(true); setErr(null);
    try {
      const res = await fetch(`/api/admin/agreements/${row.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'setPositions', positions: next })
      });
      const j = (await res.json().catch(() => ({}))) as { agreement?: Agreement; error?: string };
      if (!res.ok) throw new Error(j.error ?? `HTTP_${res.status}`);
      setSaved(true);
      setTimeout(() => setSaved(false), 1200);
      await onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'SAVE_FAILED');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div style={{ border: '1px solid #2A2A2A', background: '#0A0A0A', marginTop: 20, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.22em', color: colors.yellow }}>SIGNATURE ZONES</div>
        <div style={{ fontFamily: fonts.mono, fontSize: 10, color: locked ? '#888' : err ? '#E5484D' : busy ? '#888' : saved ? '#3BD16F' : '#555' }}>
          {locked ? '🔒 LOCKED (SIGNED)' : err ? `ERR: ${err}` : busy ? 'SAVING…' : saved ? 'SAVED ✓' : positions.provider || positions.client ? 'ON RECORD ✓' : 'click a page → save'}
        </div>
      </div>
      {/* Pass a no-op onChange when locked so taps do nothing; wrap in a
          pointer-events: none layer too for clear affordance. */}
      <div style={{ pointerEvents: locked ? 'none' : 'auto', opacity: locked ? 0.75 : 1 }}>
        <PdfZonePlacer url={row.fileUrl} positions={positions} onChange={locked ? () => undefined : save} />
      </div>
    </div>
  );
}

function ProviderSignBlock({ row, onDone }: { row: Agreement; onDone: () => void | Promise<void> }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);
  const [signerName, setSignerName] = useState('Muhammed Faraz Faizal');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const showForm = !row.providerSignedAt;

  useEffect(() => {
    if (!showForm) return;
    const c = canvasRef.current;
    if (!c) return;
    const resize = () => {
      const rect = c.getBoundingClientRect();
      c.width = rect.width * 2;
      c.height = rect.height * 2;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.scale(2, 2);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#111';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [showForm]);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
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
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !lastRef.current) return;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(lastRef.current.x, lastRef.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lastRef.current = p;
    if (!hasInk) setHasInk(true);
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
    setHasInk(false);
  }
  async function submit() {
    const c = canvasRef.current;
    if (!c || !hasInk || !signerName.trim()) return;
    setBusy(true); setErr(null);
    try {
      const dataUrl = c.toDataURL('image/png');
      const res = await fetch(`/api/admin/agreements/${row.id}/sign-provider`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ signerName: signerName.trim(), signatureDataUrl: dataUrl })
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'SIGN_FAILED');
      await onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'SIGN_FAILED');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ border: `1px solid ${row.providerSignedAt ? '#26402A' : '#3A3300'}`, background: row.providerSignedAt ? 'rgba(59,209,111,0.05)' : 'rgba(255,229,0,0.04)', marginTop: 20, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.22em', color: row.providerSignedAt ? '#3BD16F' : colors.yellow }}>
        {row.providerSignedAt ? '✓ SIGNED AS SERVICE PROVIDER' : 'SIGN AS SERVICE PROVIDER (OTB)'}
      </div>
      {row.providerSignedAt && row.providerSignatureDataUrl ? (
        <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ background: '#fff', padding: 8, maxWidth: 260 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={row.providerSignatureDataUrl} alt="provider signature" style={{ width: '100%', display: 'block' }} />
          </div>
          <div style={{ fontFamily: fonts.mono, fontSize: 11, color: '#C0C0C0', lineHeight: 1.7 }}>
            <div><span style={{ color: '#666' }}>Signer</span><br />{row.providerSignerName}</div>
            <div style={{ marginTop: 8 }}><span style={{ color: '#666' }}>Signed at</span><br />{new Date(row.providerSignedAt).toLocaleString()}</div>
          </div>
        </div>
      ) : (
        <>
          <div style={{ fontFamily: fonts.body, fontSize: 13, color: '#C0C0C0', lineHeight: 1.6 }}>
            Sign here first — your signature will appear on the client's signing page, so they see it already countersigned.
          </div>
          <div>
            <div style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.2em', color: '#888', marginBottom: 6 }}>FULL NAME</div>
            <input value={signerName} onChange={(e) => setSignerName(e.target.value)} style={{ background: '#000', border: '1px solid #2A2A2A', color: '#fff', padding: '10px 12px', fontSize: 14, width: '100%', fontFamily: 'inherit' }} />
          </div>
          <div style={{ background: '#fff', border: '1px solid #2A2A2A', position: 'relative' }}>
            <canvas
              ref={canvasRef}
              onPointerDown={start}
              onPointerMove={move}
              onPointerUp={end}
              onPointerCancel={end}
              onPointerLeave={end}
              style={{ display: 'block', width: '100%', height: 160, touchAction: 'none', cursor: 'crosshair' }}
            />
            {!hasInk && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', color: '#BBB', fontSize: 13, fontStyle: 'italic' }}>
                Draw your signature here
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button onClick={clearCanvas} disabled={busy} style={btnGhost}>CLEAR</button>
            <button onClick={submit} disabled={busy || !hasInk || !signerName.trim()} style={{ ...btnYellow, opacity: busy || !hasInk || !signerName.trim() ? 0.5 : 1 }}>
              {busy ? 'SIGNING…' : 'SIGN & LOCK'}
            </button>
          </div>
          {err && <div style={{ color: '#E5484D', fontFamily: fonts.mono, fontSize: 11 }}>{err}</div>}
        </>
      )}
    </div>
  );
}

const btnYellow: React.CSSProperties = {
  background: colors.yellow,
  color: '#000',
  border: 'none',
  padding: '10px 18px',
  fontFamily: fonts.mono,
  fontSize: 10,
  letterSpacing: '0.2em',
  cursor: 'pointer',
  fontWeight: 700,
  textTransform: 'uppercase'
};
const btnGhost: React.CSSProperties = {
  background: 'transparent',
  color: '#C0C0C0',
  border: '1px solid #2A2A2A',
  padding: '10px 18px',
  fontFamily: fonts.mono,
  fontSize: 10,
  letterSpacing: '0.2em',
  cursor: 'pointer',
  textTransform: 'uppercase'
};
