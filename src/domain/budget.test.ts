import { budgetStatus, budgetUsage } from './budget';
import { findDuplicates, normalizeReason } from './duplicates';
import { monthRange } from './periods';
import type { Budget, Transaction } from './types';

const sync = { createdAt: '', updatedAt: '', rev: 1 };
const budget = (id: string, categoryId: string | null, limit: number, deleted: 0 | 1 = 0): Budget => ({ ...sync, id, categoryId, limit, deleted });
const t = (over: Partial<Transaction>): Transaction => ({
  ...sync, id: 'x', deleted: 0, type: 'expense', amount: 1000, currency: 'IRR', rate: null, baseAmount: 1000,
  reason: 'خرید کتاب', categoryId: 'c1', date: '2026-11-29', ...over,
});

describe('budgetStatus', () => {
  it('799/1000 ok', () => expect(budgetStatus(799, 1000).level).toBe('ok'));
  it('800/1000 warning', () => expect(budgetStatus(800, 1000)).toEqual({ spent: 800, limit: 1000, ratioBp: 8000, level: 'warning' }));
  it('1000/1000 over', () => expect(budgetStatus(1000, 1000).level).toBe('over'));
  it('0/0 ok with ratio 0', () => expect(budgetStatus(0, 0)).toEqual({ spent: 0, limit: 0, ratioBp: 0, level: 'ok' }));
  it('7999.9 bp floors, stays ok', () => expect(budgetStatus(79999, 100000).level).toBe('ok'));
});

describe('budgetUsage', () => {
  const month = monthRange('jalali', 1405, 9);
  const txs = [
    t({ id: '1', baseAmount: 600, categoryId: 'food' }),
    t({ id: '2', baseAmount: 300, categoryId: 'rent' }),
    t({ id: '3', baseAmount: 5000, categoryId: 'food', deleted: 1 }),
    t({ id: '4', baseAmount: 5000, categoryId: 'food', date: '2026-11-21' }),
    t({ id: '5', baseAmount: 5000, categoryId: 'food', type: 'income' }),
  ];
  it('counts only live expenses inside month', () => {
    const u = budgetUsage(txs, [budget('b0', null, 1000), budget('b1', 'food', 700), budget('b2', 'rent', 100, 1)], month);
    expect(u.overall).toEqual({ spent: 900, limit: 1000, ratioBp: 9000, level: 'warning' });
    expect(u.byCategory).toEqual([{ categoryId: 'food', spent: 600, limit: 700, ratioBp: 8571, level: 'warning' }]);
  });
  it('no overall budget → null', () => expect(budgetUsage(txs, [], month)).toEqual({ overall: null, byCategory: [] }));
});

describe('duplicates', () => {
  it('normalizes Arabic letters, ZWNJ and spaces', () =>
    expect(normalizeReason('  خريد  ك‌تاب ')).toBe(normalizeReason('خرید کتاب')));
  const existing = [t({ id: 'a' }), t({ id: 'd', deleted: 1 }), t({ id: 'e', date: '2026-11-28' })];
  const cand = { id: 'new', type: 'expense' as const, amount: 1000, currency: 'IRR', date: '2026-11-29', reason: ' خريد كتاب' };
  it('finds same type/amount/currency/date/reason', () => expect(findDuplicates(cand, existing).map((x) => x.id)).toEqual(['a']));
  it('ignores itself when editing', () => expect(findDuplicates({ ...cand, id: 'a' }, existing)).toEqual([]));
  it('different currency is not duplicate', () => expect(findDuplicates({ ...cand, currency: 'USD' }, existing)).toEqual([]));
});

describe('review fix: reason key', () => {
  it('ZWNJ equals space', () => expect(normalizeReason('خرید‌کتاب')).toBe(normalizeReason('خرید کتاب')));
  it('kashida, RLM and digit script ignored', () => {
    expect(normalizeReason('کتـاب‏')).toBe(normalizeReason('کتاب'));
    expect(normalizeReason('قسط ۱۲')).toBe(normalizeReason('قسط 12'));
  });
});
