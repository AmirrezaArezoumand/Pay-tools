import { toBase } from '@/domain/money';
import { transactionSchema, BASE_CURRENCY } from '@/domain/schemas';
import type { DateRange, Transaction } from '@/domain/types';
import { nowISO } from '../clock';
import type { PayToolsDB } from '../db';
import { DataError, withDataErrors } from '../errors';

export type TransactionDraft = Pick<
  Transaction,
  'id' | 'type' | 'amount' | 'currency' | 'rate' | 'reason' | 'categoryId' | 'date' | 'note'
>;

const TABLES = (db: PayToolsDB) => [db.transactions, db.currencies, db.categories] as const;
const invalid = (message: string) => new DataError('validation', { message });

/** baseAmount is always computed here, never trusted from the form. */
async function computeBase(db: PayToolsDB, d: Pick<Transaction, 'amount' | 'currency' | 'rate'>): Promise<number> {
  if (d.currency === BASE_CURRENCY) {
    if (d.rate !== null) throw invalid('برای ارز پایه نرخ تبدیل لازم نیست');
    return d.amount;
  }
  const cur = await db.currencies.get(d.currency);
  if (!cur) throw invalid('ارز انتخاب‌شده تعریف نشده است');
  if (d.rate === null) throw invalid('نرخ تبدیل را وارد کنید');
  return toBase(d.amount, cur.decimals, d.rate);
}

/** The category must exist, be live and match the transaction type (archived ones only if `allowArchived`). */
async function assertCategory(db: PayToolsDB, categoryId: string, type: Transaction['type'], allowArchived: boolean): Promise<void> {
  const cat = await db.categories.get(categoryId);
  if (!cat || cat.deleted === 1) throw invalid('دسته انتخاب‌شده وجود ندارد');
  if (cat.type !== type) throw invalid('نوع دسته با نوع تراکنش نمی‌خواند');
  if (cat.archived === 1 && !allowArchived) throw invalid('این دسته بایگانی شده است');
}

/** Idempotent: an existing id returns the stored record untouched (double-submit safe). */
export function createTransaction(db: PayToolsDB, draft: TransactionDraft): Promise<Transaction> {
  return withDataErrors(() =>
    db.transaction('rw', TABLES(db), async () => {
      const existing = await db.transactions.get(draft.id);
      if (existing) {
        if (existing.deleted === 1) throw new DataError('conflict', { message: 'این شناسه قبلاً برای تراکنش حذف‌شده‌ای استفاده شده است' });
        return existing;
      }
      await assertCategory(db, draft.categoryId, draft.type, false);
      const now = nowISO();
      const record = transactionSchema.parse({
        ...draft,
        baseAmount: await computeBase(db, draft),
        createdAt: now, updatedAt: now, rev: 1, deleted: 0,
      }) as Transaction;
      await db.transactions.add(record);
      return record;
    }),
  );
}

export function updateTransaction(
  db: PayToolsDB,
  id: string,
  patch: Partial<Omit<TransactionDraft, 'id'>>,
): Promise<Transaction> {
  return withDataErrors(() =>
    db.transaction('rw', TABLES(db), async () => {
      const current = await db.transactions.get(id);
      if (!current || current.deleted === 1) throw new DataError('not-found');
      const merged = { ...current, ...patch };
      const moneyChanged = merged.amount !== current.amount || merged.currency !== current.currency || merged.rate !== current.rate;
      // Frozen: only re-derive when amount, currency or rate changed.
      await assertCategory(db, merged.categoryId, merged.type, merged.categoryId === current.categoryId && merged.type === current.type);
      const baseAmount = moneyChanged ? await computeBase(db, merged) : current.baseAmount;
      const next = transactionSchema.parse({ ...merged, baseAmount, updatedAt: nowISO(), rev: current.rev + 1 }) as Transaction;
      await db.transactions.put(next);
      return next;
    }),
  );
}

async function setDeleted(db: PayToolsDB, id: string, deleted: 0 | 1): Promise<void> {
  await withDataErrors(() =>
    db.transaction('rw', db.transactions, async () => {
      const current = await db.transactions.get(id);
      if (!current) throw new DataError('not-found');
      if (current.deleted === deleted) return;
      await db.transactions.put({ ...current, deleted, updatedAt: nowISO(), rev: current.rev + 1 });
    }),
  );
}

export const softDeleteTransaction = (db: PayToolsDB, id: string) => setDeleted(db, id, 1);
export const restoreTransaction = (db: PayToolsDB, id: string) => setDeleted(db, id, 0);

/** Live (not deleted) record only. */
export function getTransaction(db: PayToolsDB, id: string): Promise<Transaction | undefined> {
  return withDataErrors(async () => {
    const t = await db.transactions.get(id);
    return t && t.deleted === 0 ? t : undefined;
  });
}

export function listTransactions(db: PayToolsDB, range?: DateRange): Promise<Transaction[]> {
  return withDataErrors(() => {
    const q = range ? db.transactions.where('date').between(range.start, range.end, true, true) : db.transactions.toCollection();
    return q.filter((t) => t.deleted === 0).toArray();
  });
}
