import { monthRange } from '@/domain/periods';
import { summarize } from '@/domain/aggregate';
import type { Transaction } from '@/domain/types';
import { applyHistoryFilter, EMPTY_FILTER, paginate, type HistoryFilter } from './history-filter';

let n = 0;
const tx = (o: Partial<Transaction>): Transaction => ({
  id: `t${++n}`, type: 'expense', amount: 1000, currency: 'IRR', rate: null, baseAmount: 1000, reason: 'x',
  categoryId: 'cat-food', date: '2026-11-25', createdAt: `2026-11-25T10:00:${String(n % 60).padStart(2, '0')}.000Z`,
  updatedAt: '2026-11-25T10:00:00.000Z', rev: 1, deleted: 0, ...o,
});
const name = (id: string) => ({ 'cat-food': 'خوراک', 'cat-salary': 'حقوق' }[id] ?? id);
const f = (o: Partial<HistoryFilter> = {}): HistoryFilter => ({ ...EMPTY_FILTER, ...o });

describe('applyHistoryFilter', () => {
  it('search finds Arabic ي/ك, ZWNJ and Persian/Latin digits as the same text', () => {
    const rows = [tx({ reason: 'خرید كتاب' }), tx({ reason: 'قبض ۱۲۳' }), tx({ reason: 'نان' })];
    expect(applyHistoryFilter(rows, f({ text: 'کتاب' }), name)).toHaveLength(1);
    expect(applyHistoryFilter(rows, f({ text: 'قبض 123' }), name)).toHaveLength(1);
  });
  it('search also covers note and category name', () => {
    const rows = [tx({ note: 'هدیه تولد' }), tx({ categoryId: 'cat-salary', type: 'income' })];
    expect(applyHistoryFilter(rows, f({ text: 'تولد' }), name)).toHaveLength(1);
    expect(applyHistoryFilter(rows, f({ text: 'حقوق' }), name)).toHaveLength(1);
  });
  it('filters by type and category', () => {
    const rows = [tx({}), tx({ type: 'income', categoryId: 'cat-salary' })];
    expect(applyHistoryFilter(rows, f({ type: 'income' }), name)).toHaveLength(1);
    expect(applyHistoryFilter(rows, f({ categoryId: 'cat-food' }), name)).toHaveLength(1);
  });
  it('Azar 1405 includes 30 Azar and excludes 1 Dey', () => {
    const rows = [tx({ date: '2026-11-22' }), tx({ date: '2026-12-21' }), tx({ date: '2026-12-22' }), tx({ date: '2026-11-21' })];
    const out = applyHistoryFilter(rows, f({ range: monthRange('jalali', 1405, 9) }), name);
    expect(out.map((t) => t.date).sort()).toEqual(['2026-11-22', '2026-12-21']);
  });
  it('never returns deleted transactions', () => {
    expect(applyHistoryFilter([tx({ deleted: 1 }), tx({})], f(), name)).toHaveLength(1);
  });
  it('sorts by amount (base) both ways and by date', () => {
    const rows = [tx({ baseAmount: 5 }), tx({ baseAmount: 50 }), tx({ baseAmount: 20 })];
    expect(applyHistoryFilter(rows, f({ sort: 'amount-desc' }), name).map((t) => t.baseAmount)).toEqual([50, 20, 5]);
    expect(applyHistoryFilter(rows, f({ sort: 'amount-asc' }), name).map((t) => t.baseAmount)).toEqual([5, 20, 50]);
    const d = [tx({ date: '2026-01-02' }), tx({ date: '2026-03-01' }), tx({ date: '2026-02-01' })];
    expect(applyHistoryFilter(d, f({ sort: 'date-desc' }), name).map((t) => t.date)).toEqual(['2026-03-01', '2026-02-01', '2026-01-02']);
  });
  it('equal keys keep a stable order (same date → newest created first), and do not mutate the input', () => {
    const a = tx({ createdAt: '2026-11-25T10:00:01.000Z' });
    const b = tx({ createdAt: '2026-11-25T10:00:09.000Z' });
    const input = [a, b];
    expect(applyHistoryFilter(input, f(), name).map((t) => t.id)).toEqual([b.id, a.id]);
    expect(input[0]).toBe(a);
    const ties = [tx({ baseAmount: 7, date: '2026-11-01' }), tx({ baseAmount: 7, date: '2026-11-09' })];
    expect(applyHistoryFilter(ties, f({ sort: 'amount-desc' }), name)[0]!.date).toBe('2026-11-09');
  });
  it('1000 transactions filter well under 100 ms', () => {
    const rows = Array.from({ length: 1000 }, (_, i) => tx({ reason: `خرید ${i}`, date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}` }));
    const t0 = performance.now();
    const out = applyHistoryFilter(rows, f({ text: 'خرید 99', sort: 'amount-desc' }), name);
    expect(performance.now() - t0).toBeLessThan(100);
    expect(out.length).toBeGreaterThan(0);
  });
  it('filtered totals equal summarize of the same list', () => {
    const rows = [tx({ baseAmount: 10 }), tx({ type: 'income', baseAmount: 100 }), tx({ baseAmount: 5, deleted: 1 })];
    const out = applyHistoryFilter(rows, f(), name);
    expect(summarize(out)).toEqual({ income: 100, expense: 10, net: 90, incomeCount: 1, expenseCount: 1 });
  });
});

describe('paginate', () => {
  const items = Array.from({ length: 120 }, (_, i) => i);
  it('splits into pages of 50', () => {
    expect(paginate(items, 1)).toMatchObject({ pages: 3, page: 1 });
    expect(paginate(items, 3).items).toHaveLength(20);
  });
  it('an out-of-range page goes to the nearest valid one', () => {
    expect(paginate(items, 9).page).toBe(3);
    expect(paginate(items, 0).page).toBe(1);
    expect(paginate(items, -4).page).toBe(1);
    expect(paginate(items, Number.NaN).page).toBe(1);
  });
  it('empty list has one empty page', () => {
    expect(paginate([], 1)).toEqual({ items: [], pages: 1, page: 1 });
  });
});
