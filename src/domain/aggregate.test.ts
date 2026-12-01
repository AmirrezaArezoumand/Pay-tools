import { balance, byCategory, largest, monthlySeries, percentChange, summarize, yearStats, type TxLike } from './aggregate';
import { monthRange, monthsOfYear } from './periods';
import type { TxType } from './types';

const tx = (type: TxType, baseAmount: number, date: string, categoryId = 'c1', deleted: 0 | 1 = 0): TxLike =>
  ({ type, baseAmount, date, categoryId, deleted });
const zero = { income: 0, expense: 0, net: 0, incomeCount: 0, expenseCount: 0 };

describe('summarize', () => {
  it('empty → zeros', () => expect(summarize([])).toEqual(zero));
  it('three in one day', () =>
    expect(summarize([tx('income', 500000, '2026-11-29'), tx('expense', 200000, '2026-11-29'), tx('expense', 100000, '2026-11-29')]))
      .toEqual({ income: 500000, expense: 300000, net: 200000, incomeCount: 1, expenseCount: 2 }));
  it('ignores deleted', () =>
    expect(summarize([tx('income', 100, '2026-11-29'), tx('income', 999, '2026-11-29', 'c1', 1)]).income).toBe(100));
  it('range filter at Jalali month start', () => {
    const r = monthRange('jalali', 1405, 9);
    expect(summarize([tx('income', 1, '2026-11-21'), tx('income', 2, '2026-11-22')], r).income).toBe(2);
  });
  it('negative net', () => expect(summarize([tx('income', 100, '2026-11-29'), tx('expense', 300, '2026-11-29')]).net).toBe(-200));
});

describe('byCategory', () => {
  it('shares sum to exactly 10000 (largest remainder)', () => {
    const rows = byCategory([tx('expense', 1, '2026-11-29', 'a'), tx('expense', 1, '2026-11-29', 'b'), tx('expense', 1, '2026-11-29', 'c')], 'expense');
    expect(rows.map((r) => r.shareBp).sort((x, y) => y - x)).toEqual([3334, 3333, 3333]);
    expect(rows.reduce((s, r) => s + r.shareBp, 0)).toBe(10000);
  });
  it('sorted descending with counts, only the requested type', () => {
    const rows = byCategory([tx('expense', 10, '2026-11-29', 'a'), tx('expense', 30, '2026-11-29', 'b'), tx('expense', 5, '2026-11-29', 'a'), tx('income', 99, '2026-11-29', 'z')], 'expense');
    expect(rows.map((r) => [r.categoryId, r.total, r.count])).toEqual([['b', 30, 1], ['a', 15, 2]]);
  });
  it('empty → []', () => expect(byCategory([], 'expense')).toEqual([]));
});

describe('monthlySeries / yearStats', () => {
  const months = monthsOfYear('jalali', 1405);
  it('empty year → 12 zero rows', () => {
    const s = monthlySeries([], months);
    expect(s).toHaveLength(12);
    s.forEach((row, i) => expect(row).toEqual({ range: months[i], ...zero }));
  });
  it('yearStats on all zeros', () =>
    expect(yearStats(monthlySeries([], months), 9)).toEqual({ maxIncomeIndex: null, maxExpenseIndex: null, avgIncome: 0, avgExpense: 0 }));
  it('yearStats average over elapsed months and max index', () => {
    const txs = [tx('income', 500, '2026-04-01'), tx('income', 400, '2026-11-25'), tx('expense', 90, '2026-06-01')];
    const st = yearStats(monthlySeries(txs, months), 9);
    expect(st.avgIncome).toBe(100);
    expect(st.avgExpense).toBe(10);
    expect(st.maxIncomeIndex).toBe(0); // Farvardin
    expect(st.maxExpenseIndex).toBe(2); // Khordad
  });
  it('editing an old transaction changes only its month', () => {
    const before = monthlySeries([tx('expense', 100, '2026-06-01'), tx('expense', 50, '2026-11-25')], months);
    const after = monthlySeries([tx('expense', 300, '2026-06-01'), tx('expense', 50, '2026-11-25')], months);
    before.forEach((row, i) => (i === 2 ? expect(after[i]!.expense).toBe(300) : expect(after[i]).toEqual(row)));
  });
});

describe('largest', () => {
  it('returns biggest of type in range, null when none', () => {
    const a = tx('expense', 10, '2026-11-29'); const b = tx('expense', 70, '2026-11-29'); const c = tx('expense', 999, '2026-11-29', 'c1', 1);
    expect(largest([a, b, c], 'expense')).toBe(b);
    expect(largest([a, b], 'income')).toBeNull();
  });
});

describe('balance', () => {
  it('initial + income − expense, excluding future', () =>
    expect(balance([tx('income', 500, '2026-11-01'), tx('expense', 200, '2026-11-30'), tx('income', 7777, '2026-12-01')], 1000, '2026-11-30')).toBe(1300));
  it('ignores deleted', () => expect(balance([tx('expense', 500, '2026-11-01', 'c1', 1)], 0, '2026-11-30')).toBe(0));
});

describe('percentChange', () => {
  it('+15', () => expect(percentChange(115, 100)).toBe(15));
  it('-50', () => expect(percentChange(50, 100)).toBe(-50));
  it('prev 0 → null', () => expect(percentChange(10, 0)).toBeNull());
  it('0/0 → null', () => expect(percentChange(0, 0)).toBeNull());
  it('rounds', () => expect(percentChange(2, 3)).toBe(-33));
});

describe('yearStats before the year starts', () => {
  it('monthsElapsed 0 → averages 0', () =>
    expect(yearStats(monthlySeries([], monthsOfYear('jalali', 1406)), 0)).toMatchObject({ avgIncome: 0, avgExpense: 0 }));
});
