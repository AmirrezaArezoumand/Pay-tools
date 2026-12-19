import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { dailySeries } from '@/domain/aggregate';
import { reportHref } from '@/domain/report-params';
import { DailyChart } from './DailyChart';
import { MonthNav } from './MonthNav';
import { ReportBody } from './ReportBody';
import { useReportData } from './useReportData';

export function MonthlyReportPage() {
  const data = useReportData('month');
  const [, setParams] = useSearchParams();
  useEffect(() => { document.title = 'گزارش ماهانه — حسابداری شخصی'; }, []);
  const rows = useMemo(() => (data?.model.range ? dailySeries(data.model.transactions, data.model.range) : []), [data]);
  if (!data || !data.model.range) return <p className="py-10 text-center text-muted">در حال بارگذاری…</p>;
  const { model, calendar, unit, years } = data;
  return (
    <ReportBody data={data} controls={<MonthNav range={model.range!} calendar={calendar} years={years} onGo={(d) => setParams(new URLSearchParams(reportHref('month', d).split('?')[1]))} />}>
      <section aria-labelledby="daily-h" className="rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3">
        <h2 id="daily-h" className="mb-3 text-base font-semibold">درآمد و هزینهٔ روزانه</h2>
        <DailyChart rows={rows} unit={unit} calendar={calendar} />
      </section>
    </ReportBody>
  );
}
