import { buildDashboardModel } from './dashboard-model';
import { monthRange } from './periods';
import type { Category, Transaction } from './types';

let n = 0;
const tx = (o: Partial<Transaction>): Transaction => ({
  id: `d${++n}`, type: 'expense', amount: 1, currency: 'IRR', rate: null, baseAmount: 1, reason: 'x',
  categoryId: 'c1', date: '2026-12-05', createdAt: `2026-12-05T10:00:${String(n % 60).padStart(2, '0')}.${String(n % 1000).padStart(3, '0')}Z`,
  updatedAt: '2026-12-05T10:00:00.000Z', rev: 1, deleted: 0, ...o,
});
const cat = (id: string, name: string, color = '#111111'): Category => ({
  id, name, color, icon: 'tag', type: 'expense', order: 0, archived: 0, createdAt: '', updatedAt: '', rev: 1, deleted: 0,
});
const CATS = [cat('c1', 'خوراک', '#f97316'), cat('c2', 'قبض', '#3b82f6')];
const TODAY = '2026-12-05'; // 14 Azar 1405
const build = (txs: Transaction[], o: Partial<Parameters<typeof buildDashboardModel>[0]> = {}) =>
  buildDashboardModel({ txs, categories: CATS, initialBalance: 0, calendar: 'jalali', today: TODAY, ...o });

describe('buildDashboardModel', () => {
  it('empty database → everything zero and isEmpty', () => {
    const m = build([]);
    expect(m.isEmpty).toBe(true);
    expect(m.month.summary).toEqual({ income: 0, expense: 0, net: 0, incomeCount: 0, expenseCount: 0 });
    expect(m.balance.total).toBe(0);
    expect(m.trend).toHaveLength(6);
    expect(m.expenseDonut).toEqual([]);
    expect(m.recent).toEqual([]);
    expect(m.year.stats.maxIncomeIndex).toBeNull();
  });

  it('only deleted rows → still empty', () => expect(build([tx({ deleted: 1 })]).isEmpty).toBe(true));

  it('current month is Azar 1405 and its first/last day are inside, 1 Dey / 21 Aban are not', () => {
    const m = build([
      tx({ date: '2026-11-22', baseAmount: 10 }), // 1 Azar
      tx({ date: '2026-12-21', baseAmount: 20 }), // 30 Azar
      tx({ date: '2026-12-22', baseAmount: 400 }), // 1 Dey
      tx({ date: '2026-11-21', baseAmount: 8000 }), // 30 Aban
    ]);
    expect(m.month).toMatchObject({ year: 1405, month: 9, range: monthRange('jalali', 1405, 9) });
    expect(m.month.summary.expense).toBe(30);
  });

  it('percent change vs previous month; zero previous → null; negative net is kept', () => {
    const m = build([
      tx({ date: '2026-11-10', type: 'income', baseAmount: 100 }), // Aban
      tx({ date: '2026-12-01', type: 'income', baseAmount: 150 }),
      tx({ date: '2026-12-02', type: 'expense', baseAmount: 500 }),
    ]);
    expect(m.month.incomeChangePct).toBe(50);
    expect(m.month.expenseChangePct).toBeNull(); // nothing spent last month
    expect(m.month.summary.net).toBe(-350);
  });

  it('future-dated rows: counted in the month with futureCount, never in the balance', () => {
    const m = build([
      tx({ date: '2026-12-05', type: 'income', baseAmount: 1000 }),
      tx({ date: '2026-12-10', type: 'expense', baseAmount: 300 }), // future, same month
      tx({ date: '2027-02-01', type: 'expense', baseAmount: 9 }), // future, other month
    ], { initialBalance: 50 });
    expect(m.month.summary.expense).toBe(300);
    expect(m.month.futureCount).toBe(1);
    expect(m.balance.total).toBe(1050);
  });

  it('deleted rows are nowhere', () => {
    const m = build([tx({ baseAmount: 77, deleted: 1 }), tx({ baseAmount: 5 })]);
    expect(m.month.summary.expense).toBe(5);
    expect(m.recent).toHaveLength(1);
    expect(m.expenseDonut.reduce((s, r) => s + r.total, 0)).toBe(5);
  });

  it('balance sparkline: 6 month-end balances, the last equals the total, earlier ones ignore later rows', () => {
    const m = build([
      tx({ date: '2026-09-25', type: 'income', baseAmount: 1000 }), // Mehr
      tx({ date: '2026-11-25', type: 'expense', baseAmount: 400 }), // Azar
    ], { initialBalance: 100 });
    expect(m.balance.monthEnds).toHaveLength(6);
    const values = m.balance.monthEnds.map((x) => x.value);
    expect(values.at(-1)).toBe(m.balance.total);
    expect(m.balance.total).toBe(700);
    expect(values[3]).toBe(1100); // end of Mehr (before the Azar expense)
    expect(values[0]).toBe(100); // before anything happened
  });

  it('first month of the year: previous month is Esfand of last year and the 6 months span two years', () => {
    const m = build([tx({ date: '2026-03-10', baseAmount: 5 })], { today: '2026-03-25' }); // 4 Farvardin 1405
    expect(m.month).toMatchObject({ year: 1405, month: 1 });
    expect(m.trend[4]!.range).toEqual(monthRange('jalali', 1404, 12));
    expect(m.trend[0]!.range).toEqual(monthRange('jalali', 1404, 8));
    expect(m.trend[4]!.expense).toBe(5); // 10 Mar 2026 = 19 Esfand 1404
  });

  it('Gregorian calendar: other month boundaries, same balance and same all-time totals', () => {
    const rows = [
      tx({ date: '2026-12-01', type: 'income', baseAmount: 100 }),
      tx({ date: '2026-11-30', type: 'expense', baseAmount: 40 }),
    ];
    const j = build(rows);
    const g = build(rows, { calendar: 'gregorian' });
    expect(g.balance.total).toBe(j.balance.total);
    expect(j.month.summary.expense).toBe(40); // 30 Nov is in Azar
    expect(g.month.summary.expense).toBe(0); // 30 Nov is November
    expect(g.month.range).toEqual({ start: '2026-12-01', end: '2026-12-31' });
  });

  it('odd rial sums stay exact', () => {
    const m = build([tx({ baseAmount: 47501 }), tx({ baseAmount: 47501 })]);
    expect(m.month.summary.expense).toBe(95002);
  });

  it('year block: summary, elapsed months and stats', () => {
    const m = build([
      tx({ date: '2026-04-10', type: 'income', baseAmount: 900 }),
      tx({ date: '2026-12-01', type: 'income', baseAmount: 100 }),
    ]);
    expect(m.year.year).toBe(1405);
    expect(m.year.summary.income).toBe(1000);
    expect(m.year.stats.avgIncome).toBe(Math.round(1000 / 9)); // 9 months elapsed (Azar)
    expect(m.year.stats.maxIncomeIndex).toBe(0); // 10 Apr 2026 = 21 Farvardin → month index 0
  });

  it('day block covers today only', () => {
    const m = build([tx({ baseAmount: 3 }), tx({ date: '2026-12-04', baseAmount: 9 })]);
    expect(m.day.expense).toBe(3);
  });

  it('donut: one category = 100%', () => {
    const m = build([tx({ baseAmount: 10 }), tx({ baseAmount: 5 })]);
    expect(m.expenseDonut).toEqual([{ categoryId: 'c1', name: 'خوراک', color: '#f97316', total: 15, shareBp: 10000 }]);
  });

  it('donut: 15 categories → top 5 + «سایر», shares sum to exactly 10000', () => {
    const cats = Array.from({ length: 15 }, (_, i) => cat(`k${i}`, `دسته ${i}`));
    const rows = cats.map((c, i) => tx({ categoryId: c.id, baseAmount: 100 + i * 7 }));
    const m = build(rows, { categories: cats });
    expect(m.expenseDonut).toHaveLength(6);
    expect(m.expenseDonut.at(-1)).toMatchObject({ categoryId: 'other', name: 'سایر' });
    expect(m.expenseDonut.reduce((s, r) => s + r.shareBp, 0)).toBe(10000);
    expect(m.expenseDonut.reduce((s, r) => s + r.total, 0)).toBe(rows.reduce((s, r) => s + r.baseAmount, 0));
    expect(m.expenseDonut[0]!.total).toBeGreaterThanOrEqual(m.expenseDonut[1]!.total);
  });

  it('donut: exactly 5 categories → no «سایر»', () => {
    const cats = Array.from({ length: 5 }, (_, i) => cat(`k${i}`, `دسته ${i}`));
    const m = build(cats.map((c) => tx({ categoryId: c.id, baseAmount: 10 })), { categories: cats });
    expect(m.expenseDonut.some((r) => r.categoryId === 'other')).toBe(false);
  });

  it('donut: unknown category → «بدون دسته»; archived category keeps its name', () => {
    const archived = { ...cat('c9', 'قدیمی'), archived: 1 as const };
    const m = build([tx({ categoryId: 'ghost', baseAmount: 9 }), tx({ categoryId: 'c9', baseAmount: 5 })], { categories: [...CATS, archived] });
    expect(m.expenseDonut.map((r) => r.name)).toEqual(['بدون دسته', 'قدیمی']);
  });

  it('recent: newest 5 by date then creation time', () => {
    const rows = Array.from({ length: 8 }, (_, i) => tx({ date: `2026-12-0${(i % 4) + 1}`, reason: `r${i}` }));
    const m = build(rows);
    expect(m.recent).toHaveLength(5);
    const keys = m.recent.map((t) => `${t.date}|${t.createdAt}`);
    expect(keys).toEqual([...keys].sort().reverse());
  });

  it('5000 transactions build in under 100 ms', () => {
    const rows = Array.from({ length: 5000 }, (_, i) =>
      tx({ baseAmount: 100 + (i % 97), type: i % 3 === 0 ? 'income' : 'expense', date: `2026-1${i % 3}-${String((i % 27) + 1).padStart(2, '0')}`, categoryId: i % 2 ? 'c1' : 'c2' }),
    );
    build(rows); // warm-up
    const t0 = performance.now();
    build(rows);
    expect(performance.now() - t0).toBeLessThan(100);
  });
});
