import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { put } from '@vercel/blob';

// Ratio-based signature placement (0..1 relative to page size), set by
// the admin by tapping on the PDF in the admin panel.
export type SigZone = {
  page: number;   // 1-indexed PDF page number
  xR: number;     // left edge, fraction of page width
  yR: number;     // top edge, fraction of page height (y grows DOWN in UI)
  wR: number;     // zone width, fraction of page width
  hR: number;     // zone height, fraction of page height
};

export type SigPositions = {
  provider?: SigZone;
  client?: SigZone;
};

// Stamps both signatures inline onto the original PDF at the admin-chosen
// positions (DocuSign-style). Returns the public Blob URL of the signed
// copy. If a position is missing for a party, that signature is appended
// to a new page at the end instead — never dropped.
export async function stampSignedPdf(opts: {
  originalPdfUrl: string;
  originalFileName: string;
  title: string;
  providerSignatureDataUrl: string;
  providerSignerName: string;
  providerSignedAt: Date;
  clientSignatureDataUrl: string;
  clientSignerName: string;
  clientSignedAt: Date;
  positions?: SigPositions | null;
}): Promise<string> {
  const res = await fetch(opts.originalPdfUrl);
  if (!res.ok) throw new Error(`Failed to fetch original PDF: ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());

  const pdf = await PDFDocument.load(bytes);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  async function pngImage(dataUrl: string) {
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
    return pdf.embedPng(Uint8Array.from(Buffer.from(base64, 'base64')));
  }
  const providerPng = await pngImage(opts.providerSignatureDataUrl);
  const clientPng = await pngImage(opts.clientSignatureDataUrl);

  function stampAt(zone: SigZone, img: Awaited<ReturnType<typeof pngImage>>, when: Date) {
    const pageIdx = Math.max(0, Math.min(pdf.getPageCount() - 1, zone.page - 1));
    const page = pdf.getPage(pageIdx);
    const { width, height } = page.getSize();
    const w = zone.wR * width;
    const h = zone.hR * height;
    const x = zone.xR * width;
    // UI is top-origin, PDF coordinates are bottom-origin.
    const y = height - zone.yR * height - h;
    // Scale signature image to fit the zone, centered.
    const scale = Math.min(w / img.width, h / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    page.drawImage(img, {
      x: x + (w - drawW) / 2,
      y: y + (h - drawH) / 2,
      width: drawW,
      height: drawH
    });
    // Just the signed-on date, right under the signature. Name isn't
    // drawn — the PDF template already prints it under the line.
    const dateStr = when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const dateY = Math.max(4, y - 10);
    page.drawText(dateStr, { x, y: dateY, size: 9, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
  }

  const parties: Array<{ role: 'provider' | 'client'; zone?: SigZone; img: Awaited<ReturnType<typeof pngImage>>; name: string; at: Date }> = [
    { role: 'provider', zone: opts.positions?.provider, img: providerPng, name: opts.providerSignerName, at: opts.providerSignedAt },
    { role: 'client',   zone: opts.positions?.client,   img: clientPng,   name: opts.clientSignerName,   at: opts.clientSignedAt }
  ];

  // Fallback appended page for any party without a zone.
  const missing = parties.filter((p) => !p.zone);
  if (missing.length > 0) {
    const extra = pdf.addPage([595.28, 841.89]);
    const { width, height } = extra.getSize();
    extra.drawRectangle({ x: 0, y: height - 90, width, height: 90, color: rgb(0.05, 0.05, 0.05) });
    extra.drawText('EXECUTED AGREEMENT', { x: 48, y: height - 45, size: 11, font: fontBold, color: rgb(1, 0.898, 0) });
    extra.drawText(opts.title.toUpperCase(), { x: 48, y: height - 70, size: 16, font: fontBold, color: rgb(1, 1, 1) });
    const blockW = (width - 48 * 3) / 2;
    const blockY = height - 260;
    const blockH = 160;
    missing.forEach((p, i) => {
      const bx = 48 + i * (blockW + 48);
      extra.drawRectangle({ x: bx, y: blockY, width: blockW, height: blockH, borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 1 });
      extra.drawText(p.role === 'provider' ? 'SERVICE PROVIDER' : 'CLIENT', { x: bx + 10, y: blockY + blockH - 18, size: 8, font: fontBold, color: rgb(0.4, 0.4, 0.4) });
      const scale = Math.min((blockW - 20) / p.img.width, 70 / p.img.height);
      const dw = p.img.width * scale;
      const dh = p.img.height * scale;
      extra.drawImage(p.img, { x: bx + (blockW - dw) / 2, y: blockY + blockH - 30 - dh, width: dw, height: dh });
      extra.drawLine({ start: { x: bx + 10, y: blockY + 40 }, end: { x: bx + blockW - 10, y: blockY + 40 }, thickness: 0.5, color: rgb(0.6, 0.6, 0.6) });
      extra.drawText(p.name, { x: bx + 10, y: blockY + 24, size: 11, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
      extra.drawText(p.at.toUTCString(), { x: bx + 10, y: blockY + 10, size: 7, font, color: rgb(0.45, 0.45, 0.45) });
    });
  }

  // Inline stamping for parties with zones.
  for (const p of parties) {
    if (p.zone) stampAt(p.zone, p.img, p.at);
  }

  const outBytes = await pdf.save();
  const now = new Date();
  const yyyymm = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
  const safe = opts.originalFileName.replace(/\.pdf$/i, '').replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 60);
  const path = `agreements-signed/${yyyymm}/${Date.now()}-${safe}-signed.pdf`;
  const blob = await put(path, Buffer.from(outBytes), {
    access: 'public',
    addRandomSuffix: false,
    contentType: 'application/pdf'
  });
  return blob.url;
}
