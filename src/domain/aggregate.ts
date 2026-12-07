import { sumSafe } from './money';
import { inRange } from './periods';
import type { DateRange, ISODate, Transaction, TxType } from './types';

export type TxLike = Pick<Transaction, 'type' | 'baseAmount' | 'categoryId' | 'date' | 'deleted'>;
export interface Summary { income: number; expense: number; net: number; incomeCount: number; expenseCount: number }

const live = <T extends TxLike>(txs: readonly T[], range?: DateRange): T[] =>
  txs.filter((t) => t.deleted === 0 && (!range || inRange(t.date, range)));

export function summarize(txs: readonly TxLike[], range?: DateRange): Summary {
  const rows = live(txs, range);
  const inc = rows.filter((t) => t.type === 'income').map((t) => t.baseAmount);
  const exp = rows.filter((t) => t.type === 'expense').map((t) => t.baseAmount);
  const income = sumSafe(inc);
  const expense = sumSafe(exp);
  return { income, expense, net: sumSafe([income, -expense]), incomeCount: inc.length, expenseCount: exp.length };
}

/** سهم‌ها به ده‌هزارم؛ با روش بزرگ‌ترین باقی‌مانده تا مجموع دقیقاً ۱۰۰۰۰ شود. */
export function byCategory(txs: readonly TxLike[], type: TxType, range?: DateRange) {
  const map = new Map<string, { total: number; count: number }>();
  for (const t of live(txs, range)) {
    if (t.type !== type) continue;
    const cur = map.get(t.categoryId) ?? { total: 0, count: 0 };
    map.set(t.categoryId, { total: sumSafe([cur.total, t.baseAmount]), count: cur.count + 1 });
  }
  const rows = [...map].map(([categoryId, v]) => ({ categoryId, ...v, shareBp: 0 }))
    .sort((a, b) => b.total - a.total || a.categoryId.localeCompare(b.categoryId));
  const grand = sumSafe(rows.map((r) => r.total));
  if (grand === 0) return rows;
  const G = BigInt(grand);
  const parts = rows.map((r, i) => {
    const scaled = BigInt(r.total) * 10000n;
    return { i, floor: Number(scaled / G), rem: scaled % G };
  });
  let left = 10000 - parts.reduce((s, p) => s + p.floor, 0);
  [...parts].sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1))
    .forEach((p) => { if (left > 0) { p.floor += 1; left -= 1; } });
  parts.forEach((p) => { rows[p.i]!.shareBp = p.floor; });
  return rows;
}

export function monthlySeries(txs: readonly TxLike[], months: readonly DateRange[]): ({ range: DateRange } & Summary)[] {
  return months.map((range) => ({ range, ...summarize(txs, range) }));
}

/** One row per calendar day of the range (empty days included), for the daily chart. Pure UTC arithmetic: no DST day is skipped or repeated. */
export function dailySeries(txs: readonly TxLike[], range: DateRange): { date: ISODate; income: number; expense: number }[] {
  const byDate = new Map<ISODate, { income: number[]; expense: number[] }>();
  for (const t of live(txs, range)) {
    const e = byDate.get(t.date) ?? { income: [], expense: [] };
    e[t.type].push(t.baseAmount);
    byDate.set(t.date, e);
  }
  const [y, m, d] = range.start.split('-').map(Number) as [number, number, number];
  const end = Date.UTC(...(range.end.split('-').map(Number) as [number, number, number]).map((v, i) => (i === 1 ? v - 1 : v)) as [number, number, number]);
  const rows: { date: ISODate; income: number; expense: number }[] = [];
  for (let ms = Date.UTC(y, m - 1, d); ms <= end; ms += 86_400_000) {
    const date = new Date(ms).toISOString().slice(0, 10);
    const e = byDate.get(date);
    rows.push({ date, income: e ? sumSafe(e.income) : 0, expense: e ? sumSafe(e.expense) : 0 });
  }
  return rows;
}

export function largest<T extends TxLike>(txs: readonly T[], type: TxType, range?: DateRange): T | null {
  let best: T | null = null;
  for (const t of live(txs, range)) if (t.type === type && (!best || t.baseAmount > best.baseAmount)) best = t;
  return best;
}

export function yearStats(series: ReturnType<typeof monthlySeries>, monthsElapsed: number) {
  const maxIndex = (key: 'income' | 'expense'): number | null => {
    let idx: number | null = null;
    series.forEach((row, i) => { if (row[key] > 0 && (idx === null || row[key] > series[idx]![key])) idx = i; });
    return idx;
  };
  const avg = (key: 'income' | 'expense') =>
    monthsElapsed > 0 ? Math.round(sumSafe(series.map((r) => r[key])) / monthsElapsed) : 0;
  return { maxIncomeIndex: maxIndex('income'), maxExpenseIndex: maxIndex('expense'), avgIncome: avg('income'), avgExpense: avg('expense') };
}

/** موجودی تا امروز: تراکنش‌های آینده حساب نمی‌شوند. */
export function balance(txs: readonly TxLike[], initialBalance: number, today: ISODate): number {
  const s = summarize(txs.filter((t) => t.date <= today));
  return sumSafe([initialBalance, s.net]);
}

export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}
