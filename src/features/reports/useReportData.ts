import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { useCategories, useSettings, useTransactions } from '@/data/hooks/queries';
import { yearMonthOf } from '@/domain/periods';
import { parseReportParams, type ReportParamKind } from '@/domain/report-params';
import { buildReportModel, type ReportModel } from '@/domain/report-model';
import type { Calendar, Category, DisplayUnit, ISODate, Transaction } from '@/domain/types';
import { useToday } from '@/lib/today';

export interface ReportData {
  model: ReportModel;
  categories: Category[];
  calendar: Calendar;
  unit: DisplayUnit;
  today: ISODate;
  /** The URL held a period we could not read, so the current one is shown instead. */
  fellBack: boolean;
  /** Years (in the display calendar) that have data, plus the current and the selected one — for the year select. */
  years: number[];
  allTransactions: Transaction[];
}

/** One source for all three report pages: the period comes from the URL, the numbers from buildReportModel. */
export function useReportData(kind: ReportParamKind): ReportData | null {
  const [params] = useSearchParams();
  const txs = useTransactions();
  const categories = useCategories({ includeArchived: true });
  const settings = useSettings();
  const today = useToday();
  const query = params.toString();

  return useMemo(() => {
    if (!txs || !categories || !settings) return null;
    const { calendar, displayUnit: unit } = settings;
    const { range, fellBack } = parseReportParams(kind, new URLSearchParams(query), today, calendar);
    // `now` only feeds todayISO() inside the model, so it is derived from the (midnight-aware) `today`; the PDF takes a real timestamp at click time.
    const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
    const model = buildReportModel({ kind, range, txs, categories, calendar, unit, now: new Date(ty, tm - 1, td, 12) });
    const set = new Set<number>([yearMonthOf(today, calendar).year, yearMonthOf(range.start, calendar).year]);
    for (const t of txs) if (t.deleted === 0) set.add(yearMonthOf(t.date, calendar).year);
    return { model, categories, calendar, unit, today, fellBack, years: [...set].sort((a, b) => b - a), allTransactions: txs };
  }, [kind, query, txs, categories, settings, today]);
}
