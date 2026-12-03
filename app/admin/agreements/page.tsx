'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AdminHeader from '@/components/AdminHeader';
import { colors, fonts } from '@/lib/tokens';

type Row = {
  id: string;
  kind: 'agreement' | 'proposal';
  title: string;
  clientName: string;
  clientCompany: string | null;
  projectRef: string | null;
  fileName: string;
  fileUrl: string;
  shareToken: string | null;
  status: 'draft' | 'sent' | 'viewed' | 'signed' | 'archived';
  signerName: string | null;
  signedAt: string | null;
  firstViewedAt: string | null;
  lastViewedAt: string | null;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
};

type Filter = 'all' | 'agreement' | 'proposal' | 'signed';

export default function AgreementsAdminPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/agreements');
      const data = (await res.json()) as { agreements?: Row[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'LOAD_FAILED');
      setRows(data.agreements ?? []);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'LOAD_FAILED');
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    if (filter === 'all') return rows;
    if (filter === 'signed') return rows.filter((r) => r.status === 'signed');
    return rows.filter((r) => r.kind === filter);
  }, [rows, filter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <AdminHeader />

      <section
        style={{
          padding: '46px 40px 24px 40px',
          maxWidth: 1180,
          width: '100%',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 14
        }}
      >
        <div style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: '0.2em', color: colors.yellow }}>
          [ MODULE_05 // CLIENT PROJECT PORTAL ]
        </div>
        <h1
          style={{
            fontFamily: fonts.display,
            fontWeight: 900,
            fontSize: 'clamp(30px, 5vw, 54px)',
            lineHeight: 1,
            margin: 0,
            textTransform: 'uppercase'
          }}
        >
          AGREEMENTS &amp;<br />PROPOSALS.
        </h1>
        <p style={{ margin: 0, maxWidth: '58ch', fontSize: 15, lineHeight: 1.6, color: '#9A9A9A' }}>
          Upload a PDF, get a shareable link, send it to the client. Once they sign in their browser, the signature lands right back here with a timestamp and IP audit.
        </p>
      </section>

      <section style={{ padding: '6px 40px 20px 40px', maxWidth: 1180, width: '100%', margin: '0 auto' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(['all', 'agreement', 'proposal', 'signed'] as Filter[]).map((f) => {
              const active = filter === f;
              return (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  style={{
                    background: active ? colors.yellow : 'transparent',
                    color: active ? '#000' : colors.mutedSoft,
                    border: `1px solid ${active ? colors.yellow : '#2A2A2A'}`,
                    padding: '7px 14px',
                    fontFamily: fonts.mono,
                    fontSize: 10,
                    letterSpacing: '0.2em',
                    cursor: 'pointer',
                    textTransform: 'uppercase',
                    fontWeight: active ? 700 : 500
                  }}
                >
                  {f}
                </button>
              );
            })}
          </div>
          <button
            onClick={() => setShowForm((v) => !v)}
            style={{
              background: showForm ? '#2A2A2A' : colors.yellow,
              color: showForm ? colors.yellow : '#000',
              border: 'none',
              padding: '10px 22px',
              fontFamily: fonts.mono,
              fontSize: 11,
              letterSpacing: '0.2em',
              cursor: 'pointer',
              textTransform: 'uppercase',
              fontWeight: 700
            }}
          >
            {showForm ? '× CLOSE' : '+ NEW UPLOAD'}
          </button>
        </div>

        {showForm && <UploadForm onDone={async () => { setShowForm(false); await load(); }} />}

        {err && (
          <div style={{ border: '1px solid #3A2020', background: 'rgba(229,72,77,0.08)', padding: '12px 16px', color: '#E5484D', fontFamily: fonts.mono, fontSize: 11 }}>
            ERROR: {err}
          </div>
        )}

        <div style={{ border: '1px solid #242424', background: '#0F0F0F' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1.2fr 0.9fr 0.9fr 0.5fr', gap: 12, padding: '14px 18px', borderBottom: '1px solid #242424', fontFamily: fonts.mono, fontSize: 10, letterSpacing: '0.18em', color: '#5A5A5A' }}>
            <div>TITLE</div><div>CLIENT</div><div>STATUS</div><div>UPDATED</div><div style={{ textAlign: 'right' }}>OPEN</div>
          </div>
          {loading ? (
            <div style={{ padding: 30, fontFamily: fonts.mono, fontSize: 11, color: '#666' }}>LOADING…</div>
          ) : filtered.length === 0 ? (
            <div style={{ padding: 30, fontFamily: fonts.mono, fontSize: 11, color: '#666' }}>
              {filter === 'all' ? 'NOTHING HERE YET. HIT + NEW UPLOAD TO ADD YOUR FIRST AGREEMENT.' : 'NO MATCHES.'}
            </div>
          ) : (
            filtered.map((r) => <RowItem key={r.id} r={r} />)
          )}
        </div>
      </section>
    </div>
  );
}

function UploadForm({ onDone }: { onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<'agreement' | 'proposal'>('agreement');
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientCompany, setClientCompany] = useState('');
  const [projectRef, setProjectRef] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!file) return setErr('Pick a PDF first.');
    if (!title.trim() || !clientName.trim()) return setErr('Title and client name are required.');

    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const up = await fetch('/api/admin/upload-pdf', { method: 'POST', body: form });
      const upData = (await up.json()) as { url?: string; error?: string };
      if (!up.ok || !upData.url) throw new Error(upData.error ?? 'UPLOAD_FAILED');

      const res = await fetch('/api/admin/agreements', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind,
          title,
          clientName,
          clientCompany,
          projectRef,
          notes,
          fileUrl: upData.url,
          fileName: file.name
        })
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        throw new Error(d.error ?? 'CREATE_FAILED');
      }
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'FAILED');
    } finally {
      setBusy(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    background: '#0A0A0A',
    border: '1px solid #2A2A2A',
    color: '#fff',
    padding: '10px 12px',
    fontFamily: fonts.mono,
    fontSize: 12,
    width: '100%'
  };
  const labelStyle: React.CSSProperties = {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: '0.18em',
    color: '#8A8A8A',
    textTransform: 'uppercase',
    marginBottom: 5
  };

  return (
    <form onSubmit={submit} style={{ border: '1px solid #2A2A2A', background: '#0A0A0A', padding: 20, marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        <div>
          <div style={labelStyle}>Type</div>
          <select value={kind} onChange={(e) => setKind(e.target.value as 'agreement' | 'proposal')} style={inputStyle}>
            <option value="agreement">Agreement (signable)</option>
            <option value="proposal">Proposal (view-only)</option>
          </select>
        </div>
        <div>
          <div style={labelStyle}>Title</div>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Al-Quran App Agreement" style={inputStyle} />
        </div>
        <div>
          <div style={labelStyle}>Client Name</div>
          <input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Yemin Sajid" style={inputStyle} />
        </div>
        <div>
          <div style={labelStyle}>Client Company</div>
          <input value={clientCompany} onChange={(e) => setClientCompany(e.target.value)} placeholder="Greentech Apps Foundation" style={inputStyle} />
        </div>
        <div>
          <div style={labelStyle}>Internal Project Ref</div>
          <input value={projectRef} onChange={(e) => setProjectRef(e.target.value)} placeholder="Al-Quran App Rebrand" style={inputStyle} />
        </div>
        <div>
          <div style={labelStyle}>PDF File</div>
          <input
            type="file"
            accept="application/pdf"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              if (f) {
                // Parse "Agreement | Al-Quran App Rebranding.pdf" style names.
                const base = f.name.replace(/\.pdf$/i, '').trim();
                const parts = base.split(/\s*[|–—\-:]\s*/).filter(Boolean);
                const first = parts[0] ?? '';
                const rest = parts.slice(1).join(' - ').trim() || base;
                let inferredKind: 'agreement' | 'proposal' = kind;
                if (/^(agreement|contract|retainer|sow)$/i.test(first)) inferredKind = 'agreement';
                else if (/^proposal$/i.test(first)) inferredKind = 'proposal';
                if (inferredKind !== kind) setKind(inferredKind);
                const prettyProject = rest.replace(/\s+/g, ' ').trim();
                if (!title) setTitle(`${prettyProject} ${inferredKind === 'agreement' ? 'Agreement' : 'Proposal'}`);
                if (!projectRef) setProjectRef(prettyProject);
              }
            }}
            style={{ ...inputStyle, padding: 8 }}
          />
        </div>
      </div>
      <div>
        <div style={labelStyle}>Internal Notes (not shown to client)</div>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} style={{ ...inputStyle, fontFamily: fonts.body, fontSize: 13 }} />
      </div>
      {err && <div style={{ color: '#E5484D', fontFamily: fonts.mono, fontSize: 11 }}>{err}</div>}
      <div>
        <button
          type="submit"
          disabled={busy}
          style={{
            background: colors.yellow,
            color: '#000',
            border: 'none',
            padding: '11px 24px',
            fontFamily: fonts.mono,
            fontSize: 11,
            letterSpacing: '0.2em',
            cursor: busy ? 'wait' : 'pointer',
            textTransform: 'uppercase',
            fontWeight: 700,
            opacity: busy ? 0.6 : 1
          }}
        >
          {busy ? 'UPLOADING…' : 'UPLOAD & SAVE'}
        </button>
      </div>
    </form>
  );
}

function RowItem({ r }: { r: Row }) {
  const statusColor: Record<Row['status'], string> = {
    draft: '#777',
    sent: '#4A90E2',
    viewed: colors.yellow,
    signed: colors.green,
    archived: '#555'
  };
  return (
    <Link
      href={`/admin/agreements/${r.id}`}
      style={{
        display: 'grid',
        gridTemplateColumns: '1.6fr 1.2fr 0.9fr 0.9fr 0.5fr',
        gap: 12,
        padding: '16px 18px',
        borderBottom: '1px solid #1A1A1A',
        fontFamily: fonts.mono,
        fontSize: 12,
        color: '#D0D0D0',
        textDecoration: 'none',
        alignItems: 'center'
      }}
    >
      <div>
        <div style={{ color: '#fff', fontWeight: 600 }}>{r.title}</div>
        <div style={{ fontSize: 10, color: '#666', marginTop: 3, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
          {r.kind} · {r.fileName}
        </div>
      </div>
      <div>
        <div style={{ color: '#D0D0D0' }}>{r.clientName}</div>
        {r.clientCompany && <div style={{ fontSize: 10, color: '#666', marginTop: 3 }}>{r.clientCompany}</div>}
      </div>
      <div>
        <span style={{ background: '#1A1A1A', border: `1px solid ${statusColor[r.status]}33`, color: statusColor[r.status], padding: '4px 9px', fontSize: 10, letterSpacing: '0.18em', textTransform: 'uppercase' }}>
          {r.status}
        </span>
        {r.viewCount > 0 && <div style={{ fontSize: 9, color: '#555', marginTop: 4 }}>{r.viewCount} view{r.viewCount === 1 ? '' : 's'}</div>}
      </div>
      <div style={{ color: '#888', fontSize: 11 }}>
        {new Date(r.updatedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
      </div>
      <div style={{ textAlign: 'right', color: colors.yellow, letterSpacing: '0.2em', fontSize: 10 }}>→</div>
    </Link>
  );
}
