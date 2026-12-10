import { Document, Page, Text, pdf } from '@react-pdf/renderer';
import { createElement } from 'react';
import { registerFonts } from './fonts';

/** Smoke document for Task 6.1; replaced by ReportDocument in 6.3. */
export async function renderSmoke(fontBase: string, text: string): Promise<Blob> {
  registerFonts(fontBase);
  const doc = createElement(Document, null, createElement(Page, { size: 'A4', style: { fontFamily: 'Vazirmatn' } }, createElement(Text, null, text)));
  return pdf(doc).toBlob();
}
