import { backupFileSchema } from '@/domain/schemas';
import { setCategoryBudget, setOverallBudget } from './repos/budgets.repo';
import { createTransaction, softDeleteTransaction, updateTransaction } from './repos/transactions.repo';
import { removeCategory } from './repos/categories.repo';
import { getSettings } from './repos/settings.repo';
import { createTestDb } from './test-utils';

it('anything the repos write can be exported and re-imported (backupFileSchema accepts it)', async () => {
  const db = createTestDb();
  const base = { type: 'expense' as const, reason: 'r', categoryId: 'cat-food', date: '2026-11-29' };
  await createTransaction(db, { ...base, id: 'a', amount: 1200000, currency: 'IRR', rate: null });
  await createTransaction(db, { ...base, id: 'b', amount: 5, currency: 'USD', rate: 950010 });
  await updateTransaction(db, 'b', { amount: 7 });
  await createTransaction(db, { ...base, id: 'c', amount: 9, currency: 'EUR', rate: 1000000, categoryId: 'cat-bills' });
  await softDeleteTransaction(db, 'c');
  await setOverallBudget(db, 5000);
  await setOverallBudget(db, null);
  await setOverallBudget(db, 7000);
  await setCategoryBudget(db, 'cat-food', 100);
  await removeCategory(db, 'cat-food'); // archived
  const file = {
    format: 'paytools-backup', schemaVersion: 1, appVersion: '1.0.0', exportedAt: new Date().toISOString(), checksum: 'a'.repeat(64),
    data: {
      transactions: await db.transactions.toArray(), categories: await db.categories.toArray(),
      currencies: await db.currencies.toArray(), budgets: await db.budgets.toArray(), settings: await getSettings(db),
    },
  };
  const r = backupFileSchema.safeParse(file);
  expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
});
