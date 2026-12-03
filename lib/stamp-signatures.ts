import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { put } from '@vercel/blob';

// Takes the original PDF URL plus both captured signatures and
// produces a signed PDF: a new last page carrying the OTB and client
// signatures side by side, stamped with their names, dates and the
// agreement title. Keeps the original pages untouched.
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
}): Promise<string> {
  const res = await fetch(opts.originalPdfUrl);
  if (!res.ok) throw new Error(`Failed to fetch original PDF: ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());

  const pdf = await PDFDocument.load(bytes);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // Add a fresh "Signatures" page at the end, A4 portrait.
  const page = pdf.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();

  // Header
  page.drawRectangle({ x: 0, y: height - 90, width, height: 90, color: rgb(0.05, 0.05, 0.05) });
  page.drawText('EXECUTED AGREEMENT', {
    x: 48, y: height - 45,
    size: 11, font: fontBold, color: rgb(1, 0.898, 0)
  });
  page.drawText(opts.title.toUpperCase(), {
    x: 48, y: height - 70,
    size: 16, font: fontBold, color: rgb(1, 1, 1)
  });

  // Decode the two PNG data URLs
  async function png(dataUrl: string) {
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
    const buf = Uint8Array.from(Buffer.from(base64, 'base64'));
    return pdf.embedPng(buf);
  }
  const providerPng = await png(opts.providerSignatureDataUrl);
  const clientPng = await png(opts.clientSignatureDataUrl);

  // Two signature blocks side by side
  const blockW = (width - 48 * 3) / 2;
  const blockY = height - 260;
  const blockH = 160;

  function block(
    x: number,
    label: string,
    name: string,
    date: Date,
    img: Awaited<ReturnType<typeof png>>
  ) {
    // Box
    page.drawRectangle({ x, y: blockY, width: blockW, height: blockH, borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 1 });
    // Label
    page.drawText(label, { x: x + 10, y: blockY + blockH - 18, size: 8, font: fontBold, color: rgb(0.4, 0.4, 0.4) });
    // Signature image, scaled to fit top 100px
    const maxW = blockW - 20;
    const maxH = 70;
    const imgW = img.width;
    const imgH = img.height;
    const scale = Math.min(maxW / imgW, maxH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    page.drawImage(img, {
      x: x + (blockW - drawW) / 2,
      y: blockY + blockH - 30 - drawH,
      width: drawW,
      height: drawH
    });
    // Name underline
    page.drawLine({
      start: { x: x + 10, y: blockY + 40 },
      end: { x: x + blockW - 10, y: blockY + 40 },
      thickness: 0.5,
      color: rgb(0.6, 0.6, 0.6)
    });
    page.drawText(name, { x: x + 10, y: blockY + 24, size: 11, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText(date.toUTCString(), { x: x + 10, y: blockY + 10, size: 7, font, color: rgb(0.45, 0.45, 0.45) });
  }

  block(48, 'SERVICE PROVIDER', opts.providerSignerName, opts.providerSignedAt, providerPng);
  block(48 + blockW + 48, 'CLIENT', opts.clientSignerName, opts.clientSignedAt, clientPng);

  // Footer note
  page.drawText('Both parties have signed this agreement electronically. Drawn signatures carry the same intent as handwritten ones.', {
    x: 48, y: 60, size: 8, font, color: rgb(0.5, 0.5, 0.5), maxWidth: width - 96, lineHeight: 11
  });
  page.drawText(`Generated ${new Date().toUTCString()} · Outta The Box`, {
    x: 48, y: 36, size: 7, font, color: rgb(0.55, 0.55, 0.55)
  });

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
