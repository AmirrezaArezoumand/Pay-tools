import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useUiStore } from '@/stores/ui.store';
import { PdfButton } from './PdfButton';
import { CategoryBreakdown, type CategoryTarget } from './CategoryBreakdown';
import { ReportSummary } from './ReportSummary';
import { ReportTransactions } from './ReportTransactions';
import type { ReportData } from './useReportData';

/** Everything the three report pages share. Page-specific controls, charts and stats come in as slots. */
export function ReportBody({ data, controls, invalid, title, children }: {
  data: ReportData; controls: ReactNode; children?: ReactNode;
  /** When set, the controls stay mounted and this message replaces the numbers (a draft that is not a usable period). */
  invalid?: ReactNode; title?: string;
}) {
  const { model, categories, calendar, unit, today, fellBack } = data;
  const navigate = useNavigate();
  const openHistoryFor = useUiStore((s) => s.openHistoryFor);
  const drill = ({ categoryId, type }: CategoryTarget) => {
    if (!model.range) return;
    openHistoryFor({ categoryId, type, range: model.range });
    navigate('/transactions');
  };
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold lg:text-2xl">{title ?? model.title}</h1>
        <PdfButton
          disabled={invalid !== undefined}
          source={model.range ? { kind: model.kind, range: model.range, txs: data.allTransactions, categories, calendar, unit } : null}
        />
      </div>
      {fellBack && (
        <p role="status" aria-label="پیام بازه" className="rounded-xl border border-border bg-card p-3 text-sm">
          تاریخ آدرس معتبر نبود؛ بازهٔ جاری نمایش داده شد.
        </p>
      )}
      {controls}
      {invalid ?? (
        <>
          <ReportSummary model={model} />
          {children}
          <CategoryBreakdown model={model} onSelect={drill} />
          <ReportTransactions key={`${model.range?.start}_${model.range?.end}`} transactions={model.transactions} categories={categories} unit={unit} calendar={calendar} today={today} />
        </>
      )}
    </section>
  );
}
