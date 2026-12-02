import { monthRange } from '@/domain/periods';
import { setClock } from '../clock';
import { createTestDb } from '../test-utils';
import {
  createTransaction, getTransaction, listTransactions, restoreTransaction, softDeleteTransaction,
  updateTransaction, type TransactionDraft,
} from './transactions.repo';

const draft = (over: Partial<TransactionDraft> = {}): TransactionDraft => ({
  id: 't1', type: 'expense', amount: 1200000, currency: 'IRR', rate: null,
  reason: 'خرید کتاب', categoryId: 'cat-shopping', date: '2026-11-29', ...over,
});
const usd = (over: Partial<TransactionDraft> = {}) => draft({ id: 'u1', currency: 'USD', amount: 5000, rate: 950000, ...over });
let tick = 0;
beforeEach(() => { tick = 0; setClock(() => new Date(Date.UTC(2026, 10, 29, 10, 0, tick++))); });
afterEach(() => setClock(() => new Date()));

describe('createTransaction', () => {
  it('base currency', async () => {
    const t = await createTransaction(createTestDb(), draft());
    expect(t).toMatchObject({ rev: 1, deleted: 0, baseAmount: 1200000 });
    expect(t.createdAt).toBe(t.updatedAt);
  });
  it('trims the reason', async () => expect((await createTransaction(createTestDb(), draft({ reason: '  کتاب ' }))).reason).toBe('کتاب'));
  it('USD → baseAmount via toBase', async () => expect((await createTransaction(createTestDb(), usd())).baseAmount).toBe(47500000));
  it('same id twice (sequential and parallel) → one record, rev 1, first values win', async () => {
    const db = createTestDb();
    await createTransaction(db, draft());
    await createTransaction(db, draft({ amount: 999 }));
    await Promise.all([createTransaction(db, draft({ id: 'p', amount: 1 })), createTransaction(db, draft({ id: 'p', amount: 2 }))]);
    expect(await db.transactions.count()).toBe(2);
    expect(await getTransaction(db, 't1')).toMatchObject({ rev: 1, amount: 1200000 });
    expect((await getTransaction(db, 'p'))?.rev).toBe(1);
  });
  it.each([
    ['unknown currency', { currency: 'GBP', rate: 5 }],
    ['foreign without rate', { currency: 'USD', rate: null }],
    ['base currency with a rate', { rate: 10 }],
    ['zero amount', { amount: 0 }],
    ['blank reason', { reason: '   ' }],
    ['impossible date', { date: '2026-02-30' }],
  ])('%s → validation and nothing written', async (_n, over) => {
    const db = createTestDb();
    await expect(createTransaction(db, draft(over as Partial<TransactionDraft>))).rejects.toMatchObject({ code: 'validation' });
    expect(await db.transactions.count()).toBe(0);
  });
  it('overflow → overflow error', async () => {
    const db = createTestDb();
    await expect(createTransaction(db, usd({ amount: Number.MAX_SAFE_INTEGER, rate: 950000 }))).rejects.toMatchObject({ code: 'overflow' });
  });
  it('quota error on write → quota, count unchanged', async () => {
    const db = createTestDb();
    await createTransaction(db, draft());
    vi.spyOn(db.transactions, 'add').mockRejectedValue(new DOMException('full', 'QuotaExceededError'));
    await expect(createTransaction(db, draft({ id: 't2' }))).rejects.toMatchObject({ code: 'quota' });
    vi.restoreAllMocks();
    expect(await db.transactions.count()).toBe(1);
  });
});

describe('updateTransaction', () => {
  it('changing USD amount recomputes baseAmount, rev 2', async () => {
    const db = createTestDb();
    await createTransaction(db, usd());
    const t = await updateTransaction(db, 'u1', { amount: 10000 });
    expect(t).toMatchObject({ amount: 10000, baseAmount: 95000000, rev: 2 });
    expect(t.updatedAt > t.createdAt).toBe(true);
  });
  it('changing the rate recomputes', async () =>
    expect((await (async () => { const db = createTestDb(); await createTransaction(db, usd()); return updateTransaction(db, 'u1', { rate: 1000000 }); })()).baseAmount).toBe(50000000));
  it('reason/category only keeps the frozen baseAmount', async () => {
    const db = createTestDb();
    await createTransaction(db, usd());
    await db.currencies.update('USD', { lastRate: 1 }); // unrelated rate change elsewhere
    const t = await updateTransaction(db, 'u1', { reason: 'چیز دیگر', categoryId: 'cat-food' });
    expect(t).toMatchObject({ baseAmount: 47500000, rate: 950000, rev: 2, reason: 'چیز دیگر' });
  });
  it('invalid patch → validation, record unchanged', async () => {
    const db = createTestDb();
    await createTransaction(db, draft());
    await expect(updateTransaction(db, 't1', { amount: -5 })).rejects.toMatchObject({ code: 'validation' });
    expect((await getTransaction(db, 't1'))?.rev).toBe(1);
  });
  it('unknown id → not-found', async () =>
    await expect(updateTransaction(createTestDb(), 'nope', { reason: 'x' })).rejects.toMatchObject({ code: 'not-found' }));
});

describe('softDelete / restore / list', () => {
  it('soft delete hides, keeps row, bumps rev; restore brings back', async () => {
    const db = createTestDb();
    await createTransaction(db, draft());
    await softDeleteTransaction(db, 't1');
    expect(await listTransactions(db)).toEqual([]);
    expect(await db.transactions.get('t1')).toMatchObject({ deleted: 1, rev: 2 });
    await restoreTransaction(db, 't1');
    expect((await listTransactions(db)).map((t) => t.id)).toEqual(['t1']);
    expect((await getTransaction(db, 't1'))?.rev).toBe(3);
  });
  it('repeating delete/restore is a no-op', async () => {
    const db = createTestDb();
    await createTransaction(db, draft());
    await softDeleteTransaction(db, 't1');
    await softDeleteTransaction(db, 't1');
    expect((await db.transactions.get('t1'))?.rev).toBe(2);
    await restoreTransaction(db, 't1');
    await restoreTransaction(db, 't1');
    expect((await db.transactions.get('t1'))?.rev).toBe(3);
  });
  it('unknown id → not-found', async () => {
    await expect(softDeleteTransaction(createTestDb(), 'nope')).rejects.toMatchObject({ code: 'not-found' });
    await expect(restoreTransaction(createTestDb(), 'nope')).rejects.toMatchObject({ code: 'not-found' });
  });
  it('editing a deleted record → not-found; getTransaction hides it', async () => {
    const db = createTestDb();
    await createTransaction(db, draft());
    await softDeleteTransaction(db, 't1');
    await expect(updateTransaction(db, 't1', { reason: 'x' })).rejects.toMatchObject({ code: 'not-found' });
    expect(await getTransaction(db, 't1')).toBeUndefined();
  });
  it('list by Jalali month includes both boundary days only', async () => {
    const db = createTestDb();
    for (const [id, date] of [['a', '2026-11-21'], ['b', '2026-11-22'], ['c', '2026-12-21'], ['d', '2026-12-22']] as const)
      await createTransaction(db, draft({ id, date }));
    expect((await listTransactions(db, monthRange('jalali', 1405, 9))).map((t) => t.id).sort()).toEqual(['b', 'c']);
  });
});
