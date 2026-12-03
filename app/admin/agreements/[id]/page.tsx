'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import AdminHeader from '@/components/AdminHeader';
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

  async function doAction(action: 'share' | 'revoke' | 'archive' | 'reset') {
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

  async function doDelete() {
    if (!confirm('Delete this agreement? The signature record, if any, will be lost. This cannot be undone.')) return;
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

        {/* Share bar */}
        <div style={{ border: '1px solid #2A2A2A', background: '#0A0A0A', marginTop: 20, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.2em', color: colors.yellow }}>SHARE WITH CLIENT</div>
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

        {/* PDF preview + signature panel */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: 20, marginTop: 20 }}>
          <div style={{ border: '1px solid #2A2A2A', background: '#0A0A0A', minHeight: 520 }}>
            <div style={{ padding: '10px 14px', borderBottom: '1px solid #2A2A2A', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.2em', color: '#888' }}>DOCUMENT</div>
              <a href={row.fileUrl} target="_blank" rel="noopener noreferrer" style={{ fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.18em', color: colors.yellow, textDecoration: 'none' }}>
                OPEN ↗
              </a>
            </div>
            <iframe src={row.fileUrl} title={row.fileName} style={{ width: '100%', height: 620, border: 'none', background: '#1A1A1A' }} />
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
                <button onClick={() => doAction('reset')} disabled={busy} style={btnGhost}>RESET SIGNATURE (DEV)</button>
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

        <div style={{ marginTop: 22, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button onClick={() => doAction('archive')} disabled={busy || row.status === 'archived'} style={btnGhost}>ARCHIVE</button>
          <button onClick={doDelete} disabled={busy} style={{ ...btnGhost, color: '#E5484D', borderColor: '#3A2020' }}>DELETE</button>
        </div>
      </section>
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
