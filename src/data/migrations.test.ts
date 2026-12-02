import Dexie from 'dexie';
import { createDb } from './db';
import { createTransaction } from './repos/transactions.repo';
import { createTestDb } from './test-utils';

/** The pattern every future schema change follows (see the note at the top of db.ts). */
describe('migration pattern: v1 → v2', () => {
  it('upgrades existing data without counting as a user edit', async () => {
    const v1 = createTestDb();
    const before = await createTransaction(v1, {
      id: 't1', type: 'expense', amount: 100, currency: 'IRR', rate: null, reason: 'r', categoryId: 'cat-food', date: '2026-11-29',
    });
    v1.close();

    const v2 = new Dexie(v1.name);
    v2.version(1).stores({
      transactions: 'id, date, [type+date], categoryId, updatedAt, deleted',
      categories: 'id, type, updatedAt', currencies: 'code', budgets: 'id, categoryId, updatedAt',
      settings: 'key', snapshots: 'id, createdAt',
    });
    v2.version(2).stores({ transactions: 'id, date, [type+date], categoryId, updatedAt, deleted, *tags' })
      .upgrade((tx) => tx.table('transactions').toCollection().modify((t) => { t.tags = []; }));
    await v2.open();

    const after = (await v2.table('transactions').get('t1')) as Record<string, unknown>;
    expect(after.tags).toEqual([]);
    expect({ ...after, tags: undefined }).toEqual({ ...before, tags: undefined });
    expect(after.rev).toBe(1);
    expect(after.updatedAt).toBe(before.updatedAt);
    expect(await v2.table('categories').count()).toBe(16);
    v2.close();
  });

  it('the app db can still open its own v1 database after close/reopen', async () => {
    const a = createTestDb();
    await a.open();
    a.close();
    const b = createDb(a.name);
    await expect(b.open()).resolves.toBeDefined();
    b.close();
  });
});
