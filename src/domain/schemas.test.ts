import { backupFileSchema, budgetSchema, categorySchema, transactionInputSchema, transactionSchema } from './schemas';

const input = { type: 'expense', amountText: '۱۲۰٬۰۰۰', currency: 'IRR', reason: 'خرید کتاب', categoryId: 'c1', date: '2026-11-29' };
const firstError = (r: { success: boolean; error?: { issues: { message: string }[] } }) => r.error?.issues[0]?.message;
const sync = { id: 'a', createdAt: '2026-11-29T10:00:00.000Z', updatedAt: '2026-11-29T10:00:00.000Z', rev: 1, deleted: 0 };
const record = { ...sync, type: 'expense', amount: 1200000, currency: 'IRR', rate: null, baseAmount: 1200000, reason: 'خرید', categoryId: 'c1', date: '2026-11-29' };

describe('transactionInputSchema', () => {
  it('accepts a valid entry', () => expect(transactionInputSchema.safeParse(input).success).toBe(true));
  it('zero amount', () => expect(firstError(transactionInputSchema.safeParse({ ...input, amountText: '۰' }))).toBe('مبلغ باید بیشتر از صفر باشد'));
  it('negative amount rejected', () => expect(transactionInputSchema.safeParse({ ...input, amountText: '-۵' }).success).toBe(false));
  it('garbage amount', () => expect(firstError(transactionInputSchema.safeParse({ ...input, amountText: '۱۲a' }))).toBe('مبلغ نامعتبر است'));
  it('toman accepts one decimal, not two', () => {
    expect(transactionInputSchema.safeParse({ ...input, amountText: '۱۰٫۵' }).success).toBe(true);
    expect(transactionInputSchema.safeParse({ ...input, amountText: '۱۰٫۵۵' }).success).toBe(false);
  });
  it('blank reason', () => expect(firstError(transactionInputSchema.safeParse({ ...input, reason: '   ' }))).toBe('دلیل را وارد کنید'));
  it('reason over 200 chars', () => expect(transactionInputSchema.safeParse({ ...input, reason: 'ا'.repeat(201) }).success).toBe(false));
  it('note over 1000 chars', () => expect(transactionInputSchema.safeParse({ ...input, note: 'ا'.repeat(1001) }).success).toBe(false));
  it('foreign currency without rate', () =>
    expect(firstError(transactionInputSchema.safeParse({ ...input, currency: 'USD', amountText: '50' }))).toBe('نرخ تبدیل را وارد کنید'));
  it('foreign currency with rate', () =>
    expect(transactionInputSchema.safeParse({ ...input, currency: 'USD', amountText: '50.25', rateText: '۹۵٬۰۰۰' }).success).toBe(true));
  it('impossible date', () => expect(firstError(transactionInputSchema.safeParse({ ...input, date: '2026-02-30' }))).toBe('تاریخ نامعتبر است'));
  it('missing category', () => expect(transactionInputSchema.safeParse({ ...input, categoryId: '' }).success).toBe(false));
});

describe('stored record schemas', () => {
  it('valid transaction', () => expect(transactionSchema.safeParse(record).success).toBe(true));
  it('rejects fractional baseAmount', () => expect(transactionSchema.safeParse({ ...record, baseAmount: 1.5 }).success).toBe(false));
  it('rejects bad deleted flag', () => expect(transactionSchema.safeParse({ ...record, deleted: 2 }).success).toBe(false));
  it('category color must be hex (blocks CSS injection)', () => {
    const cat = { ...sync, type: 'expense', name: 'خوراک', color: '#22c55e', icon: 'utensils', order: 1, archived: 0 };
    expect(categorySchema.safeParse(cat).success).toBe(true);
    expect(categorySchema.safeParse({ ...cat, color: 'red;background:url(x)' }).success).toBe(false);
  });
  it('budget limit positive integer', () => {
    expect(budgetSchema.safeParse({ ...sync, categoryId: null, limit: 100 }).success).toBe(true);
    expect(budgetSchema.safeParse({ ...sync, categoryId: null, limit: 0 }).success).toBe(false);
  });
});

describe('backupFileSchema', () => {
  const file = {
    format: 'paytools-backup', schemaVersion: 1, appVersion: '1.0.0', exportedAt: '2026-11-29T10:00:00.000Z',
    checksum: 'a'.repeat(64),
    data: { transactions: [record], categories: [{ ...sync, id: 'c1', type: 'expense', name: 'خوراک', color: '#22c55e', icon: 'utensils', order: 1, archived: 0 }], currencies: [{ code: 'IRR', name: 'تومان', symbol: 'ت', decimals: 0, lastRate: null }], budgets: [], settings: { calendar: 'jalali' } },
  };
  it('accepts valid file', () => expect(backupFileSchema.safeParse(file).success).toBe(true));
  it('rejects other format', () => expect(backupFileSchema.safeParse({ ...file, format: 'other' }).success).toBe(false));
  it('rejects malformed checksum', () => expect(backupFileSchema.safeParse({ ...file, checksum: 'xyz' }).success).toBe(false));
  it('rejects invalid record inside', () =>
    expect(backupFileSchema.safeParse({ ...file, data: { ...file.data, transactions: [{ ...record, amount: -1 }] } }).success).toBe(false));
});

describe('schema edges', () => {
  it('date in wrong format', () =>
    expect(transactionInputSchema.safeParse({ ...input, date: '1405/09/08' }).success).toBe(false));
  it('invalid rate text', () =>
    expect(firstError(transactionInputSchema.safeParse({ ...input, currency: 'USD', amountText: '5', rateText: 'abc' }))).toBe('نرخ تبدیل نامعتبر است'));
  it('zero rate', () =>
    expect(firstError(transactionInputSchema.safeParse({ ...input, currency: 'USD', amountText: '5', rateText: '۰' }))).toBe('مبلغ باید بیشتر از صفر باشد'));
});

describe('review fix: backup cross-field integrity', () => {
  const cat = { ...sync, id: 'c1', type: 'expense', name: 'خوراک', color: '#22c55e', icon: 'utensils', order: 1, archived: 0 };
  const currencies = [{ code: 'IRR', name: 'تومان', symbol: 'ت', decimals: 0, lastRate: null }, { code: 'USD', name: 'دلار', symbol: '$', decimals: 2, lastRate: 950000 }];
  const file = (data: Record<string, unknown>) => ({
    format: 'paytools-backup', schemaVersion: 1, appVersion: '1.0.0', exportedAt: '2026-11-29T10:00:00.000Z', checksum: 'a'.repeat(64),
    data: { transactions: [record], categories: [cat], currencies, budgets: [], settings: {}, ...data },
  });
  const ok = (data: Record<string, unknown>) => backupFileSchema.safeParse(file(data)).success;
  it('baseline valid', () => expect(ok({})).toBe(true));
  it('valid USD record', () => expect(ok({ transactions: [{ ...record, currency: 'USD', amount: 5000, rate: 950000, baseAmount: 47500000 }] })).toBe(true));
  it('USD without rate rejected', () => expect(ok({ transactions: [{ ...record, currency: 'USD', amount: 5, rate: null, baseAmount: 999999999 }] })).toBe(false));
  it('USD baseAmount mismatch rejected', () => expect(ok({ transactions: [{ ...record, currency: 'USD', amount: 5000, rate: 950000, baseAmount: 1 }] })).toBe(false));
  it('IRR with rate rejected', () => expect(ok({ transactions: [{ ...record, rate: 100, amount: 5, baseAmount: 7 }] })).toBe(false));
  it('IRR baseAmount ≠ amount rejected', () => expect(ok({ transactions: [{ ...record, baseAmount: record.amount + 1 }] })).toBe(false));
  it('unknown currency rejected', () => expect(ok({ transactions: [{ ...record, currency: 'EUR', rate: 1, baseAmount: 1 }] })).toBe(false));
  it('unknown category rejected', () => expect(ok({ transactions: [{ ...record, categoryId: 'nope' }] })).toBe(false));
  it('duplicate ids rejected', () => expect(ok({ transactions: [record, record] })).toBe(false));
  it('two active overall budgets rejected', () => {
    const b = (id: string, deleted = 0) => ({ ...sync, id, categoryId: null, limit: 100, deleted });
    expect(ok({ budgets: [b('b1'), b('b2')] })).toBe(false);
    expect(ok({ budgets: [b('b1'), b('b2', 1)] })).toBe(true);
  });
});
