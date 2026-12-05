import { balance, byCategory, monthlySeries, percentChange, summarize, yearStats, type Summary } from './aggregate';
import { UNCATEGORIZED } from './report-model';
import { dayRange, inRange, monthName, monthRange, monthsOfYear, previousMonth, yearMonthOf, yearRange } from './periods';
import type { Calendar, Category, DateRange, ISODate, Transaction } from './types';

export const DONUT_TOP = 5;
export const TREND_MONTHS = 6;

export interface DonutSlice { categoryId: string; name: string; color: string; total: number; shareBp: number }

export interface DashboardModel {
  today: ISODate;
  month: {
    year: number; month: number; range: DateRange; summary: Summary;
    /** Live rows in this month dated after today: they are counted in `summary` but not in the balance. */
    futureCount: number;
    incomeChangePct: number | null; expenseChangePct: number | null;
  };
  balance: { total: number; monthEnds: { range: DateRange; value: number }[] };
  day: Summary;
  year: { year: number; summary: Summary; stats: ReturnType<typeof yearStats> };
  trend: ({ range: DateRange; label: string } & Summary)[];
  expenseDonut: DonutSlice[];
  recent: Transaction[];
  isEmpty: boolean;
}

export interface DashboardInput {
  txs: readonly Transaction[];
  categories: readonly Category[];
  initialBalance: number;
  calendar: Calendar;
  today: ISODate;
}

const OTHER = { categoryId: 'other', name: 'سایر', color: '#94a3b8' } as const;

/** Everything the dashboard shows, computed from transactions only. Pure: no React, no storage. */
export function buildDashboardModel({ txs, categories, initialBalance, calendar, today }: DashboardInput): DashboardModel {
  const live = txs.filter((t) => t.deleted === 0);
  const { year, month } = yearMonthOf(today, calendar);
  const range = monthRange(calendar, year, month);

  // The last TREND_MONTHS months, oldest first, ending with the current one.
  const months: { year: number; month: number }[] = [{ year, month }];
  while (months.length < TREND_MONTHS) {
    const first = months[0]!;
    months.unshift(previousMonth(calendar, first.year, first.month));
  }
  const ranges = months.map((m) => monthRange(calendar, m.year, m.month));
  const trend = monthlySeries(live, ranges).map((row, i) => ({ ...row, label: monthName(calendar, months[i]!.month) }));

  const summary = trend[TREND_MONTHS - 1]!;
  const prev = trend[TREND_MONTHS - 2]!;
  const { income, expense, net, incomeCount, expenseCount } = summary;

  const catById = new Map(categories.map((c) => [c.id, c]));
  const rows = byCategory(live, 'expense', range).map<DonutSlice>((r) => {
    const c = catById.get(r.categoryId);
    return { categoryId: r.categoryId, name: c?.name ?? UNCATEGORIZED.name, color: c?.color ?? UNCATEGORIZED.color, total: r.total, shareBp: r.shareBp };
  });
  const expenseDonut = rows.length <= DONUT_TOP ? rows : [
    ...rows.slice(0, DONUT_TOP),
    {
      ...OTHER,
      total: rows.slice(DONUT_TOP).reduce((s, r) => s + r.total, 0),
      shareBp: rows.slice(DONUT_TOP).reduce((s, r) => s + r.shareBp, 0),
    },
  ];

  const yRange = yearRange(calendar, year);
  const ySeries = monthlySeries(live, monthsOfYear(calendar, year));

  return {
    today,
    month: {
      year, month, range,
      summary: { income, expense, net, incomeCount, expenseCount },
      futureCount: live.filter((t) => t.date > today && inRange(t.date, range)).length,
      incomeChangePct: percentChange(income, prev.income),
      expenseChangePct: percentChange(expense, prev.expense),
    },
    balance: {
      total: balance(live, initialBalance, today),
      monthEnds: ranges.map((r) => ({ range: r, value: balance(live, initialBalance, r.end < today ? r.end : today) })),
    },
    day: summarize(live, dayRange(today)),
    year: { year, summary: summarize(live, yRange), stats: yearStats(ySeries, month) },
    trend,
    expenseDonut,
    recent: [...live]
      .sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0) : a.date < b.date ? 1 : -1))
      .slice(0, 5),
    isEmpty: live.length === 0,
  };
}
