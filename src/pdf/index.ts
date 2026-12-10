import { pdf } from '@react-pdf/renderer';
import type { ReportModel } from '@/domain/report-model';
import { registerFonts } from './fonts';
import { buildPdfView } from './prepare';
import { ReportDocument } from './ReportDocument';

/** The only entry point of the lazily loaded PDF chunk. `fontBase` is the URL prefix (or, in tests, directory) of the TTF files. */
export async function renderReportPdf(model: ReportModel, generatedAt: Date, fontBase: string): Promise<{ blob: Blob; fileName: string }> {
  registerFonts(fontBase);
  const view = buildPdfView(model, generatedAt);
  return { blob: await pdf(ReportDocument({ view })).toBlob(), fileName: view.fileName };
}
