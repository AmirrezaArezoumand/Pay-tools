import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { DatePicker } from '@/components/common/DatePicker';
import { dailySeries } from '@/domain/aggregate';
import { faDigits } from '@/domain/periods';
import { DAILY_CHART_MAX_DAYS, rangeDays, reportHref } from '@/domain/report-params';
import type { ISODate } from '@/domain/types';
import { DailyChart } from './DailyChart';
import { ReportBody } from './ReportBody';
import { useReportData, type ReportData } from './useReportData';

export function RangeReportPage() {
  const data = useReportData('range');
  useEffect(() => { document.title = 'گزارش بازهٔ دلخواه — حسابداری شخصی'; }, []);
  if (!data || !data.model.range) return <p className="py-10 text-center text-muted">در حال بارگذاری…</p>;
  return <RangeInner data={data} />;
}

function RangeInner({ data }: { data: ReportData }) {
  const { model, calendar, unit } = data;
  const range = model.range!;
  const [, setParams] = useSearchParams();
  const [from, setFrom] = useState<ISODate>(range.start);
  const [to, setTo] = useState<ISODate>(range.end);
  const [fromOk, setFromOk] = useState(true);
  const [toOk, setToOk] = useState(true);
  const [seen, setSeen] = useState(range);
  const usable = fromOk && toOk && from <= to;

  // A change that came from outside (back button, a link) restarts the draft from the URL; the pickers stay mounted.
  if (seen.start !== range.start || seen.end !== range.end) {
    setSeen(range);
    setFrom(range.start);
    setTo(range.end);
  }

  // The URL only ever receives a complete, ordered range; anything else stays a draft.
  // This watches the whole draft, so it also fires when the user retypes a value equal to the old one (the picker then skips onChange).
  useEffect(() => {
    if (usable && (from !== range.start || to !== range.end)) {
      setParams(new URLSearchParams(reportHref('range', { start: from, end: to }).split('?')[1]));
    }
  }, [usable, from, to, range.start, range.end, setParams]);

  const controls = (
    <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
      <DatePicker label="از تاریخ" value={from} calendar={calendar} onValidityChange={setFromOk} onChange={setFrom} />
      <DatePicker label="تا تاریخ" value={to} calendar={calendar} onValidityChange={setToOk} onChange={setTo} />
    </div>
  );
  const invalid = usable ? undefined : (
    <p role="alert" className="text-sm text-expense">بازهٔ تاریخ معتبر نیست (تاریخ را درست وارد کنید و شروع را قبل از پایان بگذارید)</p>
  );
  const days = rangeDays(range);
  return (
    <ReportBody data={data} controls={controls} invalid={invalid} title={usable ? undefined : 'گزارش بازهٔ دلخواه'}>
      <section aria-labelledby="daily-h" className="rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3">
        <h2 id="daily-h" className="mb-3 text-base font-semibold">درآمد و هزینهٔ روزانه</h2>
        {days <= DAILY_CHART_MAX_DAYS ? (
          <DailyChart rows={dailySeries(model.transactions, range)} unit={unit} calendar={calendar} />
        ) : (
          <p className="py-6 text-center text-sm text-muted">
            این بازه {faDigits(days)} روز است و نمودار روزانه برای بازهٔ بیش از {faDigits(DAILY_CHART_MAX_DAYS)} روز نمایش داده نمی‌شود؛ برای بازهٔ بلند از گزارش سالانه استفاده کنید.
          </p>
        )}
      </section>
    </ReportBody>
  );
}
