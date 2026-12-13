// Test helper only: extracts the text of every page of a PDF with pdfjs.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export async function pdfPages(bytes: Uint8Array): Promise<string[]> {
  const doc = await getDocument({ data: bytes, useSystemFonts: false }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '));
  }
  return pages;
}

export interface PdfItem { page: number; str: string; x: number; y: number; w: number }

/** Test helper only: every text run with its position (pdf points, origin bottom-left), to check layout and reading order. */
export async function pdfItems(bytes: Uint8Array): Promise<PdfItem[]> {
  const doc = await getDocument({ data: bytes, useSystemFonts: false }).promise;
  const out: PdfItem[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    for (const it of content.items) if ('str' in it && it.str.trim()) out.push({ page: i, str: it.str, x: it.transform[4]!, y: it.transform[5]!, w: it.width });
  }
  return out;
}
