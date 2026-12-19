import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Money } from '@/components/common/Money';
import { faDigits, monthName } from '@/domain/periods';
import { reportHref } from '@/domain/report-params';
import { StatStrip } from '@/features/dashboard/StatStrip';
import { TrendChart } from '@/features/dashboard/TrendChart';
import { ReportBody } from './ReportBody';
import { useReportData } from './useReportData';
import { YearNav } from './YearNav';

export function YearlyReportPage() {
  const data = useReportData('year');
  const [, setParams] = useSearchParams();
  useEffect(() => { document.title = 'گزارش سالانه — حسابداری شخصی'; }, []);
  const model = data?.model;
  if (!data || !model?.range || !model.monthly || !model.stats) return <p className="py-10 text-center text-muted">در حال بارگذاری…</p>;
  const { calendar, unit, years, today } = data;
  const { range, monthly, stats } = model;
  const rows = monthly.map((m, i) => ({ ...m, label: monthName(calendar, i + 1), started: m.range.start <= today }));
  const elapsed = rows.filter((r) => r.started).length;
  const peak = (i: number | null, key: 'income' | 'expense') => (i === null || !monthly[i] ? '—' : <><span>{rows[i]!.label}</span> · <Money rial={monthly[i]![key]} unit={unit} tone={key} /></>);
  const avg = (v: number, key: 'income' | 'expense') => (elapsed === 0 ? '—' : <Money rial={v} unit={unit} tone={key} />);
  return (
    <ReportBody data={data} controls={<YearNav range={range} calendar={calendar} years={years} onGo={(d) => setParams(new URLSearchParams(reportHref('year', d).split('?')[1]))} />}>
      <section aria-labelledby="months-h" className="rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3">
        <h2 id="months-h" className="mb-3 text-base font-semibold">درآمد و هزینهٔ ماه‌به‌ماه</h2>
        <TrendChart trend={rows} unit={unit} caption="روند درآمد و هزینه در ماه‌های سال" />
      </section>
      <StatStrip
        title="آمار سال"
        items={[
          { label: 'بیشترین درآمد', value: peak(stats.maxIncomeIndex, 'income') },
          { label: 'بیشترین هزینه', value: peak(stats.maxExpenseIndex, 'expense') },
          { label: 'میانگین ماهانهٔ درآمد', value: avg(stats.avgIncome, 'income') },
          { label: 'میانگین ماهانهٔ هزینه', value: avg(stats.avgExpense, 'expense') },
          { label: 'مبنای میانگین', value: elapsed === 0 ? 'این سال هنوز شروع نشده' : `بر پایهٔ ${faDigits(elapsed)} ماه گذشته` },
        ]}
      />
      <section aria-labelledby="mlist-h" className="rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3">
        <h2 id="mlist-h" className="mb-3 text-base font-semibold">خلاصهٔ ماه‌ها</h2>
        <ul aria-label="خلاصهٔ ماه‌های سال" className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.range.start} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
              <Link to={reportHref('month', r.range.start)} aria-label={`گزارش ${r.label}`} className="w-20 font-medium text-primary hover:underline">{r.label}</Link>
              <span className="flex-1 text-xs text-muted">{r.started ? '' : 'هنوز شروع نشده'}</span>
              <Money rial={r.income} unit={unit} tone="income" />
              <Money rial={r.expense} unit={unit} tone="expense" />
              <Money rial={r.net} unit={unit} sign tone={r.net > 0 ? 'income' : r.net < 0 ? 'expense' : 'neutral'} />
            </li>
          ))}
        </ul>
      </section>
    </ReportBody>
  );
}
