import { inRange } from '@/domain/periods';
import { normalizeReason } from '@/domain/duplicates';
import type { DateRange, Transaction, TxType } from '@/domain/types';

export type HistorySort = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc';

export interface HistoryFilter {
  text: string;
  type: 'all' | TxType;
  categoryId: string | null;
  range: DateRange | null;
  sort: HistorySort;
}

export const EMPTY_FILTER: HistoryFilter = { text: '', type: 'all', categoryId: null, range: null, sort: 'date-desc' };
export const PAGE_SIZE = 50;

const byNewest = (a: Transaction, b: Transaction) =>
  a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
const cmpDate = (a: Transaction, b: Transaction) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

const COMPARE: Record<HistorySort, (a: Transaction, b: Transaction) => number> = {
  'date-desc': (a, b) => -cmpDate(a, b) || byNewest(a, b),
  'date-asc': (a, b) => cmpDate(a, b) || byNewest(a, b),
  'amount-desc': (a, b) => b.baseAmount - a.baseAmount || -cmpDate(a, b) || byNewest(a, b),
  'amount-asc': (a, b) => a.baseAmount - b.baseAmount || -cmpDate(a, b) || byNewest(a, b),
};

/** Pure: filters (never deleted rows), then sorts a copy with a total order, so paging never reshuffles. */
export function applyHistoryFilter(
  txs: readonly Transaction[],
  f: HistoryFilter,
  categoryName: (id: string) => string,
): Transaction[] {
  const q = normalizeReason(f.text);
  const catNames = new Map<string, string>();
  const nameKey = (id: string) => {
    let v = catNames.get(id);
    if (v === undefined) { v = normalizeReason(categoryName(id)); catNames.set(id, v); }
    return v;
  };
  return txs
    .filter((t) =>
      t.deleted === 0 &&
      (f.type === 'all' || t.type === f.type) &&
      (f.categoryId === null || t.categoryId === f.categoryId) &&
      (f.range === null || inRange(t.date, f.range)) &&
      (q === '' || normalizeReason(t.reason).includes(q) || normalizeReason(t.note ?? '').includes(q) || nameKey(t.categoryId).includes(q)),
    )
    .sort(COMPARE[f.sort]);
}

export function paginate<T>(items: readonly T[], page: number, size = PAGE_SIZE): { items: T[]; pages: number; page: number } {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Number.isFinite(page) ? Math.min(Math.max(1, Math.trunc(page)), pages) : 1;
  return { items: items.slice((p - 1) * size, p * size), pages, page: p };
}
