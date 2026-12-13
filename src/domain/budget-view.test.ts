import { buildBudgetView } from './budget-view';
import type { Budget, Category, Transaction } from './types';

const sync = { createdAt: '', updatedAt: '', rev: 1 };
const cat = (id: string, name: string, order: number, archived: 0 | 1 = 0, type: 'expense' | 'income' = 'expense'): Category =>
  ({ ...sync, id, type, name, color: '#111111', icon: 'x', order, archived, deleted: 0 });
const budget = (categoryId: string | null, limit: number, deleted: 0 | 1 = 0): Budget => ({ ...sync, id: `b-${categoryId}`, categoryId, limit, deleted });
const tx = (over: Partial<Transaction>): Transaction => ({
  ...sync, id: Math.random().toString(36), deleted: 0, type: 'expense', amount: 1, currency: 'IRR', rate: null, baseAmount: 1,
  reason: 'r', categoryId: 'food', date: '2026-12-02', ...over,
});
const categories = [cat('food', 'خوراک', 0), cat('rent', 'مسکن', 1), cat('old', 'قدیمی', 2, 1), cat('sal', 'حقوق', 3, 0, 'income')];
const view = (txs: Transaction[], budgets: Budget[], over: Partial<Parameters<typeof buildBudgetView>[0]> = {}) =>
  buildBudgetView({ txs, budgets, categories, calendar: 'jalali', today: '2026-12-05', ...over });

describe('buildBudgetView', () => {
  it('names the month in the display calendar and lists one row per active expense category', () => {
    const v = view([], []);
    expect(v.month).toMatchObject({ year: 1405, month: 9, range: { start: '2026-11-22', end: '2026-12-21' } });
    expect(v.overall).toMatchObject({ categoryId: null, limit: null, spent: 0, level: 'ok' });
    expect(v.categories.map((r) => r.categoryId)).toEqual(['food', 'rent']); // no income, no archived without budget
    expect(v.categories.every((r) => r.limit === null)).toBe(true);
    expect(v.hasAny).toBe(false);
  });

  it('measures the overall cap against all expense in the month, categories against their own', () => {
    const v = view([tx({ baseAmount: 600, categoryId: 'food' }), tx({ baseAmount: 300, categoryId: 'rent' }), tx({ baseAmount: 9999, type: 'income', categoryId: 'sal' }), tx({ baseAmount: 5000, date: '2026-11-21' })],
      [budget(null, 1000), budget('food', 500)]);
    expect(v.overall).toMatchObject({ spent: 900, limit: 1000, ratioBp: 9000, level: 'warning', overBy: 0 });
    expect(v.categories.find((r) => r.categoryId === 'food')).toMatchObject({ spent: 600, limit: 500, level: 'over', overBy: 100 });
    expect(v.categories.find((r) => r.categoryId === 'rent')).toMatchObject({ limit: null, spent: 300 });
    expect(v.hasAny).toBe(true);
  });

  it.each([[7999, 'ok'], [8000, 'warning'], [9999, 'warning'], [10000, 'over'], [10001, 'over']])('boundary: %i of 10000 → %s', (spent, level) => {
    expect(view([tx({ baseAmount: spent })], [budget(null, 10000)]).overall?.level).toBe(level);
  });

  it('a limit of 1 rial and a huge limit do not overflow', () => {
    expect(view([tx({ baseAmount: 2 })], [budget(null, 1)]).overall).toMatchObject({ level: 'over', overBy: 1 });
    expect(view([tx({ baseAmount: 5 })], [budget(null, Number.MAX_SAFE_INTEGER)]).overall).toMatchObject({ ratioBp: 0, level: 'ok' });
  });

  it('keeps an archived category that still has a budget, flagged archived; deleted budgets and unknown categories vanish', () => {
    const v = view([], [budget('old', 100), budget('food', 100, 1), budget('ghost', 100)]);
    expect(v.categories.find((r) => r.categoryId === 'old')).toMatchObject({ archived: true, limit: 100 });
    expect(v.categories.find((r) => r.categoryId === 'food')!.limit).toBeNull();
    expect(v.categories.some((r) => r.categoryId === 'ghost')).toBe(false);
  });

  it('counts the whole month, flags future rows, and follows the calendar', () => {
    const v = view([tx({ baseAmount: 100, date: '2026-12-20' }), tx({ baseAmount: 50 })], [budget(null, 1000)]);
    expect(v.overall).toMatchObject({ spent: 150 });
    expect(v.futureCount).toBe(1);
    const g = view([tx({ baseAmount: 100, date: '2026-11-30' }), tx({ baseAmount: 50, date: '2026-12-02' })], [budget(null, 1000)], { calendar: 'gregorian' });
    expect(g.month).toMatchObject({ year: 2026, month: 12, range: { start: '2026-12-01', end: '2026-12-31' } });
    expect(g.overall!.spent).toBe(50);
  });

  it('attention: budgeted, non-archived rows closest to their cap first, at most three', () => {
    const cats = [cat('a', 'a', 0), cat('b', 'b', 1), cat('c', 'c', 2), cat('d', 'd', 3), cat('old', 'قدیمی', 4, 1)];
    const v = buildBudgetView({
      txs: [tx({ categoryId: 'a', baseAmount: 10 }), tx({ categoryId: 'b', baseAmount: 90 }), tx({ categoryId: 'c', baseAmount: 50 }), tx({ categoryId: 'd', baseAmount: 70 }), tx({ categoryId: 'old', baseAmount: 500 })],
      budgets: [budget('a', 100), budget('b', 100), budget('c', 100), budget('d', 100), budget('old', 100)],
      categories: cats, calendar: 'jalali', today: '2026-12-05',
    });
    expect(v.attention.map((r) => r.categoryId)).toEqual(['b', 'd', 'c']);
  });
});
