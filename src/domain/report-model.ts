import { byCategory, largest, monthlySeries, summarize, yearStats, type Summary } from './aggregate';
import { faDigits, formatDate, inRange, monthName, monthsOfYear, todayISO, yearMonthOf } from './periods';
import type { Calendar, Category, DateRange, DisplayUnit, Transaction, TxType } from './types';

export type ReportKind = 'day' | 'month' | 'year' | 'range' | 'all';
export const UNCATEGORIZED = { name: 'بدون دسته', color: '#94a3b8' } as const;

type CategoryRow = { name: string; color: string } & ReturnType<typeof byCategory>[number];

export interface ReportModel {
  kind: ReportKind;
  title: string;
  range: DateRange | null;
  generatedAt: string;
  calendar: Calendar;
  unit: DisplayUnit;
  summary: Summary;
  incomeByCategory: CategoryRow[];
  expenseByCategory: CategoryRow[];
  monthly: ReturnType<typeof monthlySeries> | null;
  stats: ReturnType<typeof yearStats> | null;
  /** Live rows in the range dated after today — they are counted in `summary`, so the page says so. */
  futureCount: number;
  largestIncome: Transaction | null;
  largestExpense: Transaction | null;
  transactions: Transaction[];
}

export interface ReportInput {
  kind: ReportKind;
  range: DateRange | null;
  txs: readonly Transaction[];
  categories: readonly Category[];
  calendar: Calendar;
  unit: DisplayUnit;
  now: Date;
  yearForMonthly?: number;
}

function reportTitle(kind: ReportKind, range: DateRange | null, cal: Calendar): string {
  if (kind === 'all' || !range) return 'گزارش کامل تراکنش‌ها';
  const { year, month } = yearMonthOf(range.start, cal);
  switch (kind) {
    case 'day': return `گزارش روزانه — ${formatDate(range.start, cal)}`;
    case 'month': return `گزارش مالی ماهانه — ${monthName(cal, month)} ${faDigits(year)}`;
    case 'year': return `گزارش مالی سالانه — ${faDigits(year)}`;
    case 'range': return `گزارش بازه — ${formatDate(range.start, cal)} تا ${formatDate(range.end, cal)}`;
  }
}

export function buildReportModel(input: ReportInput): ReportModel {
  const { kind, range, txs, categories, calendar, unit, now } = input;
  const r = range ?? undefined;
  const catById = new Map(categories.map((c) => [c.id, c]));
  const withCategory = (type: TxType): CategoryRow[] =>
    byCategory(txs, type, r).map((row) => {
      const c = catById.get(row.categoryId);
      return { ...row, name: c?.name ?? UNCATEGORIZED.name, color: c?.color ?? UNCATEGORIZED.color };
    });

  let monthly: ReportModel['monthly'] = null;
  let stats: ReportModel['stats'] = null;
  if (kind === 'year') {
    const year = input.yearForMonthly ?? (range ? yearMonthOf(range.start, calendar).year : yearMonthOf(todayISO(now), calendar).year);
    const months = monthsOfYear(calendar, year);
    const today = todayISO(now);
    monthly = monthlySeries(txs, months);
    const elapsed = months.filter((m) => m.start <= today).length;
    // Months are a contiguous prefix, so slicing keeps indices valid; months that have not started never count.
    stats = yearStats(monthly.slice(0, elapsed), elapsed);
  }

  const transactions = txs
    .filter((t) => t.deleted === 0 && (!range || inRange(t.date, range)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

  return {
    kind,
    title: reportTitle(kind, range, calendar),
    range,
    generatedAt: now.toISOString(),
    calendar,
    unit,
    summary: summarize(txs, r),
    incomeByCategory: withCategory('income'),
    expenseByCategory: withCategory('expense'),
    monthly,
    stats,
    futureCount: transactions.filter((t) => t.date > todayISO(now)).length,
    largestIncome: largest(txs, 'income', r),
    largestExpense: largest(txs, 'expense', r),
    transactions,
  };
}
