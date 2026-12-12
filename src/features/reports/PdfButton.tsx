import { FileDown, Loader2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { buildReportModel, type ReportKind } from '@/domain/report-model';
import type { Calendar, Category, DateRange, DisplayUnit, Transaction } from '@/domain/types';

/** What a PDF needs: the period and the live data. The model itself is built at click time, so «تاریخ تهیه» is the real moment. */
export interface PdfSource {
  kind: ReportKind;
  range: DateRange | null;
  txs: readonly Transaction[];
  categories: readonly Category[];
  calendar: Calendar;
  unit: DisplayUnit;
}

const FONT_BASE = `${import.meta.env.BASE_URL}fonts/pdf`;

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  // Keep the link and the URL alive for a moment so the browser starts the download under this file name.
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
}

export function PdfButton({ source, disabled = false }: { source: PdfSource | null; disabled?: boolean }) {
  const [building, setBuilding] = useState(false);
  const busy = useRef(false);
  const toast = useToast();

  const run = async () => {
    if (!source || busy.current) return;
    busy.current = true;
    setBuilding(true);
    try {
      const now = new Date();
      const kind = source.kind === 'range' && source.range && source.range.start === source.range.end ? 'day' : source.kind;
      const model = buildReportModel({ ...source, kind, now });
      const { renderReportPdf } = await import('@/pdf'); // the PDF engine is a separate chunk, fetched only here
      const { blob, fileName } = await renderReportPdf(model, now, FONT_BASE);
      download(blob, fileName);
    } catch {
      toast.show('ساخت PDF ناموفق بود. دوباره تلاش کنید.');
    } finally {
      busy.current = false;
      setBuilding(false);
    }
  };

  return (
    <Button variant="outline" size="sm" disabled={!source || disabled || building} onClick={() => void run()}>
      {building ? <Loader2 aria-hidden className="animate-spin" /> : <FileDown aria-hidden />}
      {building ? 'در حال ساخت PDF…' : 'خروجی PDF'}
    </Button>
  );
}
