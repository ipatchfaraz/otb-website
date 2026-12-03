'use client';
import { useEffect, useRef, useState } from 'react';

// Renders every page of a PDF with pdf.js (loaded from cdnjs) and lets
// the admin TAP a page to drop a signature zone for either the OTB
// (provider) or the client. Positions are saved as ratios of the page
// so they survive any render scale.

export type SigZone = { page: number; xR: number; yR: number; wR: number; hR: number };
export type SigPositions = { provider?: SigZone; client?: SigZone };

type Props = {
  url: string;
  positions: SigPositions;
  onChange: (next: SigPositions) => void;
};

type PdfJsLib = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: string) => { promise: Promise<PdfJsDocument> };
};
type PdfJsDocument = { numPages: number; getPage: (n: number) => Promise<PdfJsPage> };
type PdfJsViewport = { width: number; height: number };
type PdfJsPage = {
  getViewport: (opts: { scale: number }) => PdfJsViewport;
  render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: PdfJsViewport }) => { promise: Promise<void> };
};

const V = '3.11.174';
const SRC = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${V}/pdf.min.js`;
const WORKER = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${V}/pdf.worker.min.js`;

let loader: Promise<PdfJsLib> | null = null;
function loadPdfJs(): Promise<PdfJsLib> {
  if (typeof window === 'undefined') return Promise.reject(new Error('SSR'));
  const w = window as unknown as { pdfjsLib?: PdfJsLib };
  if (w.pdfjsLib) return Promise.resolve(w.pdfjsLib);
  if (loader) return loader;
  loader = new Promise<PdfJsLib>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => {
      const lib = (window as unknown as { pdfjsLib?: PdfJsLib }).pdfjsLib;
      if (!lib) return reject(new Error('pdfjsLib missing'));
      lib.GlobalWorkerOptions.workerSrc = WORKER;
      resolve(lib);
    };
    s.onerror = () => reject(new Error('CDN load failed'));
    document.body.appendChild(s);
  });
  return loader;
}

// Default zone size when a user taps: 28% wide, 7% tall (approx. a
// signature line on an A4).
const DEFAULT_W = 0.28;
const DEFAULT_H = 0.07;

export default function PdfZonePlacer({ url, positions, onChange }: Props) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [mode, setMode] = useState<'provider' | 'client'>('provider');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  // Render all pages into the wrapper on mount / url change.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const lib = await loadPdfJs();
        const doc = await lib.getDocument(url).promise;
        if (cancelled) return;
        setNumPages(doc.numPages);
        const wrap = wrapRef.current;
        if (!wrap) return;
        wrap.querySelectorAll('[data-pdf-page]').forEach((n) => n.remove());
        const width = wrap.clientWidth;
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const scale = (width / base.width) * dpr;
          const viewport = page.getViewport({ scale });
          const container = document.createElement('div');
          container.dataset.pdfPage = String(p);
          container.style.position = 'relative';
          container.style.width = '100%';
          container.style.marginBottom = '14px';
          container.style.background = '#111';
          container.style.border = '1px solid #2A2A2A';
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.style.width = '100%';
          canvas.style.height = 'auto';
          canvas.style.display = 'block';
          container.appendChild(canvas);
          wrap.appendChild(container);
          const ctx = canvas.getContext('2d');
          if (ctx) await page.render({ canvasContext: ctx, viewport }).promise;
        }
        if (!cancelled) setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, [url]);

  function handleClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    const pageEl = target.closest('[data-pdf-page]') as HTMLElement | null;
    if (!pageEl) return;
    const page = Number(pageEl.dataset.pdfPage);
    const rect = pageEl.getBoundingClientRect();
    const xR = (e.clientX - rect.left) / rect.width - DEFAULT_W / 2;
    const yR = (e.clientY - rect.top) / rect.height - DEFAULT_H / 2;
    const zone: SigZone = {
      page,
      xR: Math.max(0, Math.min(1 - DEFAULT_W, xR)),
      yR: Math.max(0, Math.min(1 - DEFAULT_H, yR)),
      wR: DEFAULT_W,
      hR: DEFAULT_H
    };
    onChange({ ...positions, [mode]: zone });
  }

  function clearZone(role: 'provider' | 'client') {
    const next: SigPositions = { ...positions };
    delete next[role];
    onChange(next);
  }

  return (
    <div>
      <div style={{
        display: 'flex',
        gap: 8,
        marginBottom: 10,
        flexWrap: 'wrap',
        alignItems: 'center',
        fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
        fontSize: 10,
        letterSpacing: '0.18em'
      }}>
        <span style={{ color: '#888' }}>PLACING:</span>
        <button onClick={() => setMode('provider')} style={chip(mode === 'provider', '#FFE500')}>OTB (SERVICE PROVIDER)</button>
        <button onClick={() => setMode('client')} style={chip(mode === 'client', '#3BD16F')}>CLIENT</button>
        <span style={{ color: '#666', marginLeft: 'auto' }}>tap on the page to drop the signature zone</span>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 10 }}>
        <span style={{ color: '#888' }}>OTB:</span>
        <span style={{ color: positions.provider ? '#FFE500' : '#555' }}>{positions.provider ? `p${positions.provider.page} · ${(positions.provider.xR * 100).toFixed(0)}%, ${(positions.provider.yR * 100).toFixed(0)}%` : 'not placed'}</span>
        {positions.provider && <button onClick={() => clearZone('provider')} style={miniBtn}>CLEAR</button>}
        <span style={{ color: '#888', marginLeft: 12 }}>CLIENT:</span>
        <span style={{ color: positions.client ? '#3BD16F' : '#555' }}>{positions.client ? `p${positions.client.page} · ${(positions.client.xR * 100).toFixed(0)}%, ${(positions.client.yR * 100).toFixed(0)}%` : 'not placed'}</span>
        {positions.client && <button onClick={() => clearZone('client')} style={miniBtn}>CLEAR</button>}
      </div>

      <div
        ref={wrapRef}
        onClick={handleClick}
        style={{
          position: 'relative',
          maxHeight: 640,
          overflowY: 'auto',
          cursor: 'crosshair',
          padding: 4,
          border: '1px solid #2A2A2A',
          background: '#0A0A0A'
        }}
      >
        {status === 'loading' && <div style={{ color: '#888', padding: 30, fontFamily: 'ui-monospace, monospace', fontSize: 11, textAlign: 'center' }}>RENDERING {numPages || ''} PAGES…</div>}
        {status === 'error' && <div style={{ color: '#E5484D', padding: 30, fontSize: 12, textAlign: 'center' }}>Preview failed. Positions can still be guessed by role.</div>}
        {/* Overlay zones */}
        {(['provider', 'client'] as const).map((role) => {
          const z = positions[role];
          if (!z) return null;
          return (
            <ZoneOverlay
              key={role}
              wrapRef={wrapRef}
              zone={z}
              color={role === 'provider' ? '#FFE500' : '#3BD16F'}
              label={role === 'provider' ? 'OTB' : 'CLIENT'}
            />
          );
        })}
      </div>
    </div>
  );
}

function ZoneOverlay({
  wrapRef,
  zone,
  color,
  label
}: {
  wrapRef: React.RefObject<HTMLDivElement | null>;
  zone: SigZone;
  color: string;
  label: string;
}) {
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useEffect(() => {
    const compute = () => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const pageEl = wrap.querySelector(`[data-pdf-page="${zone.page}"]`) as HTMLElement | null;
      if (!pageEl) return setBox(null);
      const wrapRect = wrap.getBoundingClientRect();
      const pageRect = pageEl.getBoundingClientRect();
      setBox({
        left: pageRect.left - wrapRect.left + wrap.scrollLeft + zone.xR * pageRect.width,
        top: pageRect.top - wrapRect.top + wrap.scrollTop + zone.yR * pageRect.height,
        width: zone.wR * pageRect.width,
        height: zone.hR * pageRect.height
      });
    };
    compute();
    const wrap = wrapRef.current;
    wrap?.addEventListener('scroll', compute);
    window.addEventListener('resize', compute);
    const timer = setInterval(compute, 500);
    return () => {
      wrap?.removeEventListener('scroll', compute);
      window.removeEventListener('resize', compute);
      clearInterval(timer);
    };
  }, [wrapRef, zone]);
  if (!box) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        border: `2px solid ${color}`,
        background: `${color}22`,
        pointerEvents: 'none',
        fontFamily: 'ui-monospace, Menlo, monospace',
        fontSize: 9,
        letterSpacing: '0.2em',
        color,
        padding: 4,
        boxSizing: 'border-box'
      }}
    >
      {label}
    </div>
  );
}

function chip(active: boolean, accent: string): React.CSSProperties {
  return {
    background: active ? accent : 'transparent',
    color: active ? '#000' : accent,
    border: `1px solid ${accent}`,
    padding: '6px 10px',
    fontFamily: 'ui-monospace, Menlo, monospace',
    fontSize: 10,
    letterSpacing: '0.18em',
    cursor: 'pointer',
    fontWeight: 700
  };
}
const miniBtn: React.CSSProperties = {
  background: 'transparent',
  color: '#888',
  border: '1px solid #2A2A2A',
  padding: '2px 6px',
  fontSize: 9,
  letterSpacing: '0.15em',
  cursor: 'pointer',
  fontFamily: 'inherit'
};
