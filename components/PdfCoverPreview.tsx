'use client';
import { useEffect, useRef, useState } from 'react';

// Renders the FIRST page of a PDF as a crisp canvas thumbnail, with a
// big button underneath that opens the full PDF in a new tab. Works on
// mobile (where iOS Safari refuses to iframe a PDF) by rendering with
// pdf.js from cdnjs — no npm dep, no server rasterization.

type Props = {
  url: string;
  fileName: string;
  buttonLabel?: string;
};

type PdfJsLib = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: string) => { promise: Promise<PdfJsDocument> };
};
type PdfJsDocument = { getPage: (n: number) => Promise<PdfJsPage> };
type PdfJsViewport = { width: number; height: number };
type PdfJsPage = {
  getViewport: (opts: { scale: number }) => PdfJsViewport;
  render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: PdfJsViewport }) => { promise: Promise<void> };
};

const PDFJS_VERSION = '3.11.174';
const PDFJS_SRC = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.min.js`;
const PDFJS_WORKER = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.worker.min.js`;

let pdfJsLoader: Promise<PdfJsLib> | null = null;
function loadPdfJs(): Promise<PdfJsLib> {
  if (typeof window === 'undefined') return Promise.reject(new Error('SSR'));
  const w = window as unknown as { pdfjsLib?: PdfJsLib };
  if (w.pdfjsLib) return Promise.resolve(w.pdfjsLib);
  if (pdfJsLoader) return pdfJsLoader;
  pdfJsLoader = new Promise<PdfJsLib>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = PDFJS_SRC;
    script.async = true;
    script.onload = () => {
      const lib = (window as unknown as { pdfjsLib?: PdfJsLib }).pdfjsLib;
      if (!lib) return reject(new Error('pdfjsLib missing'));
      lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      resolve(lib);
    };
    script.onerror = () => reject(new Error('CDN load failed'));
    document.body.appendChild(script);
  });
  return pdfJsLoader;
}

export default function PdfCoverPreview({ url, fileName, buttonLabel = 'TAP TO VIEW FULL AGREEMENT' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        if (cancelled) return;
        const doc = await pdfjs.getDocument(url).promise;
        if (cancelled) return;
        const page = await doc.getPage(1);
        if (cancelled) return;
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return;
        const base = page.getViewport({ scale: 1 });
        // Fit width of container, cap at 2x for Retina crispness without
        // paying the perf cost of very large canvases on phones.
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const scale = Math.min((wrap.clientWidth || 800) / base.width, 1.4) * dpr;
        const viewport = page.getViewport({ scale });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = '100%';
        canvas.style.height = 'auto';
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        await page.render({ canvasContext: ctx, viewport }).promise;
        if (cancelled) return;
        setState('ready');
      } catch {
        if (!cancelled) setState('error');
      }
    })();
    return () => { cancelled = true; };
  }, [url]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div
        ref={wrapRef}
        style={{
          position: 'relative',
          background: '#1A1A1A',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 280,
          padding: state === 'ready' ? 0 : 20
        }}
      >
        <canvas ref={canvasRef} style={{ display: state === 'ready' ? 'block' : 'none', maxWidth: '100%' }} />
        {state === 'loading' && (
          <div style={{
            color: '#888',
            fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
            fontSize: 11,
            letterSpacing: '0.2em'
          }}>
            RENDERING PREVIEW…
          </div>
        )}
        {state === 'error' && (
          <div style={{ color: '#888', fontSize: 11, textAlign: 'center', padding: 24 }}>
            Preview unavailable — tap below to open the PDF.
          </div>
        )}
      </div>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        download={fileName}
        style={{
          display: 'block',
          padding: '16px 20px',
          background: '#FFE500',
          color: '#000',
          textAlign: 'center',
          textDecoration: 'none',
          fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
          fontSize: 11,
          letterSpacing: '0.22em',
          fontWeight: 700,
          textTransform: 'uppercase',
          borderTop: '1px solid #000'
        }}
      >
        {buttonLabel}
      </a>
    </div>
  );
}
