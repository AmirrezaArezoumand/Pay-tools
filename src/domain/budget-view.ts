import { summarize } from './aggregate';
import { budgetStatus, type BudgetLevel } from './budget';
import { monthRange, yearMonthOf } from './periods';
import { UNCATEGORIZED } from './report-model';
import type { Budget, Calendar, Category, DateRange, ISODate, Transaction } from './types';

export interface BudgetRow {
  /** null = the overall monthly cap. */
  categoryId: string | null;
  name: string;
  color: string;
  archived: boolean;
  spent: number;
  /** Rial; null when no cap is set. */
  limit: number | null;
  ratioBp: number;
  level: BudgetLevel;
  /** Rial above the cap (0 while within it). */
  overBy: number;
}

export interface BudgetView {
  month: { year: number; month: number; range: DateRange };
  /** Live expense rows of the month dated after today: counted in `spent` (the whole month counts). */
  futureCount: number;
  overall: BudgetRow;
  categories: BudgetRow[];
  /** Capped, non-archived categories closest to (or past) their cap, at most three — for the dashboard card. */
  attention: BudgetRow[];
  hasAny: boolean;
}

export const ATTENTION_MAX = 3;

/** The monthly budget screen's numbers. Pure; every status comes from `budgetStatus`. */
export function buildBudgetView({ txs, budgets, categories, calendar, today }: {
  txs: readonly Transaction[]; budgets: readonly Budget[]; categories: readonly Category[]; calendar: Calendar; today: ISODate;
}): BudgetView {
  const live = txs.filter((t) => t.deleted === 0);
  const { year, month } = yearMonthOf(today, calendar);
  const range = monthRange(calendar, year, month);
  const inMonth = live.filter((t) => t.date >= range.start && t.date <= range.end);
  const limits = new Map(budgets.filter((b) => b.deleted === 0).map((b) => [b.categoryId, b.limit]));

  const row = (categoryId: string | null, name: string, color: string, archived: boolean, spent: number): BudgetRow => {
    const limit = limits.get(categoryId) ?? null;
    const st = limit === null ? { ratioBp: 0, level: 'ok' as const } : budgetStatus(spent, limit);
    return { categoryId, name, color, archived, spent, limit, ratioBp: st.ratioBp, level: st.level, overBy: limit === null ? 0 : Math.max(0, spent - limit) };
  };
  const spentBy = (id: string) => summarize(inMonth.filter((t) => t.categoryId === id)).expense;

  const wanted = categories
    .filter((c) => c.type === 'expense' && c.deleted === 0 && (c.archived === 0 || limits.has(c.id)))
    .sort((a, b) => a.order - b.order);
  const rows = wanted.map((c) => row(c.id, c.name, c.color, c.archived === 1, spentBy(c.id)));
  const overall = row(null, 'کل ماه', UNCATEGORIZED.color, false, summarize(inMonth).expense);

  return {
    month: { year, month, range },
    futureCount: inMonth.filter((t) => t.type === 'expense' && t.date > today).length,
    overall,
    categories: rows,
    attention: rows
      .filter((r) => r.limit !== null && !r.archived)
      .sort((a, b) => b.ratioBp - a.ratioBp)
      .slice(0, ATTENTION_MAX),
    hasAny: overall.limit !== null || rows.some((r) => r.limit !== null),
  };
}
