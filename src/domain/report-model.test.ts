import { buildReportModel } from './report-model';
import { summarize } from './aggregate';
import { dayRange, monthRange, yearRange } from './periods';
import type { Category, Transaction } from './types';

const sync = { createdAt: '2026-11-29T10:00:00.000Z', updatedAt: '2026-11-29T10:00:00.000Z', rev: 1, deleted: 0 as const };
const t = (id: string, over: Partial<Transaction> = {}): Transaction => ({
  ...sync, id, type: 'expense', amount: 100, currency: 'IRR', rate: null, baseAmount: 100,
  reason: 'r', categoryId: 'food', date: '2026-11-29', ...over,
});
const cats: Category[] = [
  { ...sync, id: 'food', type: 'expense', name: 'خوراک', color: '#22c55e', icon: 'utensils', order: 1, archived: 1 },
  { ...sync, id: 'sal', type: 'income', name: 'حقوق', color: '#2563eb', icon: 'wallet', order: 1, archived: 0 },
];
const now = new Date(2026, 10, 30, 12, 0);
const base = { categories: cats, calendar: 'jalali' as const, unit: 'toman' as const, now };
const txs = [
  t('3', { date: '2026-12-01', baseAmount: 900 }),
  t('1', { date: '2026-11-22', baseAmount: 300 }),
  t('2', { date: '2026-11-25', type: 'income', categoryId: 'sal', baseAmount: 5000 }),
  t('4', { date: '2026-11-25', categoryId: 'ghost', baseAmount: 50, createdAt: '2026-11-25T08:00:00.000Z' }),
  t('5', { date: '2026-11-26', deleted: 1, baseAmount: 99999 }),
];

describe('buildReportModel', () => {
  it('month title, summary and ordering', () => {
    const range = monthRange('jalali', 1405, 9);
    const m = buildReportModel({ ...base, kind: 'month', range, txs });
    expect(m.title).toBe('گزارش مالی ماهانه — آذر ۱۴۰۵');
    expect(m.summary).toEqual(summarize(txs, range));
    expect(m.transactions.map((x) => x.id)).toEqual(['1', '4', '2', '3']);
    expect(m.monthly).toBeNull();
    expect(m.largestExpense?.id).toBe('3');
    expect(m.generatedAt).toBe(now.toISOString());
  });
  it('archived category keeps its name; missing category → بدون دسته', () => {
    const m = buildReportModel({ ...base, kind: 'month', range: monthRange('jalali', 1405, 9), txs });
    expect(m.expenseByCategory.map((r) => r.name)).toEqual(['خوراک', 'بدون دسته']);
    expect(m.incomeByCategory[0]).toMatchObject({ name: 'حقوق', color: '#2563eb', total: 5000, shareBp: 10000 });
  });
  it('year title, monthly series and stats over elapsed months', () => {
    const m = buildReportModel({ ...base, kind: 'year', range: yearRange('jalali', 1405), txs, yearForMonthly: 1405 });
    expect(m.title).toBe('گزارش مالی سالانه — ۱۴۰۵');
    expect(m.monthly).toHaveLength(12);
    expect(m.monthly![8]!.expense).toBe(1250);
    expect(m.stats?.maxExpenseIndex).toBe(8);
    expect(m.stats?.avgExpense).toBe(Math.round(1250 / 9)); // Farvardin..Azar elapsed
  });
  it('day title', () =>
    expect(buildReportModel({ ...base, kind: 'day', range: dayRange('2026-11-29'), txs }).title).toBe('گزارش روزانه — ۱۴۰۵/۰۹/۰۸'));
  it('range title', () =>
    expect(buildReportModel({ ...base, kind: 'range', range: { start: '2026-11-01', end: '2026-11-29' }, txs }).title)
      .toBe('گزارش بازه — ۱۴۰۵/۰۸/۱۰ تا ۱۴۰۵/۰۹/۰۸'));
  it('all: title, every live transaction, no range', () => {
    const m = buildReportModel({ ...base, kind: 'all', range: null, txs });
    expect(m.title).toBe('گزارش کامل تراکنش‌ها');
    expect(m.transactions).toHaveLength(4);
  });
  it('empty month', () => {
    const m = buildReportModel({ ...base, kind: 'month', range: monthRange('jalali', 1405, 1), txs });
    expect(m.transactions).toEqual([]);
    expect(m.largestExpense).toBeNull();
    expect(m.expenseByCategory).toEqual([]);
  });
});

describe('year inference', () => {
  it('year from range when yearForMonthly is omitted', () => {
    const m = buildReportModel({ ...base, kind: 'year', range: yearRange('jalali', 1404), txs });
    expect(m.monthly![0]!.range.start).toBe('2025-03-21');
    expect(m.stats?.avgExpense).toBe(0); // whole past year elapsed, nothing in it
  });
  it('gregorian month title', () =>
    expect(buildReportModel({ ...base, calendar: 'gregorian', kind: 'month', range: monthRange('gregorian', 2026, 11), txs }).title)
      .toBe('گزارش مالی ماهانه — نوامبر ۲۰۲۶'));
});

describe('buildReportModel — future rows and year stats (phase 5)', () => {
  const nowAzar = new Date(2026, 11, 5, 12, 0); // 14 Azar 1405
  const yearTxs = [
    t('a', { type: 'income', categoryId: 'sal', baseAmount: 900, date: '2026-04-10' }), // Farvardin (past)
    t('b', { type: 'income', categoryId: 'sal', baseAmount: 5000, date: '2027-02-10' }), // Bahman (future)
    t('c', { baseAmount: 300, date: '2026-12-20' }), // later this Azar → future
    t('d', { baseAmount: 100, date: '2026-12-01' }),
  ];
  const input = { ...base, now: nowAzar, kind: 'year' as const, range: yearRange('jalali', 1405), txs: yearTxs };

  it('futureCount counts live rows after today inside the range', () => {
    expect(buildReportModel(input).futureCount).toBe(2);
    expect(buildReportModel({ ...input, txs: [...yearTxs, t('x', { date: '2027-01-01', deleted: 1 })] }).futureCount).toBe(2);
    expect(buildReportModel({ ...input, kind: 'month', range: monthRange('jalali', 1405, 9) }).futureCount).toBe(1);
  });
  it('year stats ignore months that have not started (income in Bahman does not lift the average or the maximum)', () => {
    const { stats, monthly } = buildReportModel(input);
    expect(monthly).toHaveLength(12);
    expect(stats!.avgIncome).toBe(Math.round(900 / 9));
    expect(stats!.maxIncomeIndex).toBe(0); // Farvardin, not Bahman (index 10)
  });
  it('a year that has not started has zero averages', () => {
    const m = buildReportModel({ ...input, range: yearRange('jalali', 1406) });
    expect(m.stats!.avgIncome).toBe(0);
    expect(m.stats!.maxIncomeIndex).toBeNull();
  });
});
