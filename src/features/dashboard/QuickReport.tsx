import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Money } from '@/components/common/Money';
import { DatePicker } from '@/components/common/DatePicker';
import { Select } from '@/components/ui/input';
import { summarize } from '@/domain/aggregate';
import { PdfButton, type PdfSource } from '@/features/reports/PdfButton';
import { reportHref } from '@/domain/report-params';
import { customRange, monthRange, yearMonthOf, yearRange } from '@/domain/periods';
import type { Calendar, Category, DisplayUnit, ISODate, Transaction } from '@/domain/types';

type Mode = 'month' | 'year' | 'range' | 'all';

export function QuickReport({ txs, categories, calendar, unit, today }: { txs: readonly Transaction[]; categories: readonly Category[]; calendar: Calendar; unit: DisplayUnit; today: ISODate }) {
  const [mode, setMode] = useState<Mode>('month');
  const [start, setStart] = useState<ISODate>(today);
  const [end, setEnd] = useState<ISODate>(today);
  const [startOk, setStartOk] = useState(true);
  const [endOk, setEndOk] = useState(true);
  const { year, month } = yearMonthOf(today, calendar);

  const range = useMemo(() => {
    if (mode === 'all') return null; // no period: everything
    if (mode === 'month') return monthRange(calendar, year, month);
    if (mode === 'year') return yearRange(calendar, year);
    // A half-typed date or an inverted range gives no totals at all — never the previous valid range.
    return startOk && endOk && start <= end ? customRange(start, end) : null;
  }, [mode, calendar, year, month, start, end, startOk, endOk]);
  const valid = mode === 'all' || range !== null;
  const sum = useMemo(() => (valid ? summarize(txs.filter((t) => t.deleted === 0), range ?? undefined) : null), [txs, range, valid]);
  const pdfSource: PdfSource | null = valid ? { kind: mode === 'all' ? 'all' : mode, range, txs, categories, calendar, unit } : null;

  return (
    <section role="group" aria-label="گزارش سریع" className="rounded-2xl border border-border bg-card p-5 max-lg:rounded-xl max-lg:p-3.5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-muted">گزارش سریع</h2>
        <Select aria-label="بازه" className="w-40" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
          <option value="month">این ماه</option>
          <option value="year">امسال</option>
          <option value="range">بازهٔ دلخواه</option>
          <option value="all">همهٔ تراکنش‌ها</option>
        </Select>
      </div>
      {mode === 'range' && (
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <DatePicker label="از تاریخ" value={start} onChange={setStart} onValidityChange={setStartOk} calendar={calendar} />
          <DatePicker label="تا تاریخ" value={end} onChange={setEnd} onValidityChange={setEndOk} calendar={calendar} />
        </div>
      )}
      {sum ? (
        <dl className="grid grid-cols-3 gap-3">
          <div><dt className="text-xs text-muted">درآمد</dt><dd className="font-semibold"><Money rial={sum.income} unit={unit} tone="income" /></dd></div>
          <div><dt className="text-xs text-muted">هزینه</dt><dd className="font-semibold"><Money rial={sum.expense} unit={unit} tone="expense" /></dd></div>
          <div><dt className="text-xs text-muted">خالص</dt><dd className="font-semibold"><Money rial={sum.net} unit={unit} sign /></dd></div>
        </dl>
      ) : (
        <p role="alert" className="text-sm text-expense">بازهٔ تاریخ معتبر نیست (تاریخ را درست وارد کنید و شروع را قبل از پایان بگذارید)</p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {range && mode !== 'all' && <Link to={mode === 'range' ? reportHref('range', range) : reportHref(mode, today)} className="text-sm text-primary hover:underline">مشاهده گزارش</Link>}
        <PdfButton source={pdfSource} />
      </div>
    </section>
  );
}
