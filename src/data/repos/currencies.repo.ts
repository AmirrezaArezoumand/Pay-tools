import { BASE_CURRENCY, currencySchema } from '@/domain/schemas';
import type { Currency } from '@/domain/types';
import type { PayToolsDB } from '../db';
import { DataError, withDataErrors } from '../errors';

const usedBy = async (db: PayToolsDB, code: string) => (await db.transactions.toArray()).some((t) => t.currency === code);

/** `decimals` defines what every stored amount means, so it is frozen once a transaction (even a deleted one) uses it. */
export function upsertCurrency(db: PayToolsDB, c: Currency): Promise<void> {
  return withDataErrors(() =>
    db.transaction('rw', db.currencies, db.transactions, async () => {
      const next = currencySchema.parse(c);
      if (next.code === BASE_CURRENCY && next.lastRate !== null) throw new DataError('validation', { message: 'ارز پایه نرخ تبدیل ندارد' });
      const cur = await db.currencies.get(next.code);
      if (cur && cur.decimals !== next.decimals) {
        if (next.code === BASE_CURRENCY) throw new DataError('conflict', { message: 'ارز پایه قابل تغییر نیست' });
        if (await usedBy(db, next.code)) throw new DataError('conflict', { message: 'برای این ارز تراکنش ثبت شده و تعداد رقم اعشار آن قابل تغییر نیست' });
      }
      await db.currencies.put(next);
    }),
  );
}

export function setLastRate(db: PayToolsDB, code: string, rate: number): Promise<void> {
  return withDataErrors(() =>
    db.transaction('rw', db.currencies, async () => {
      const cur = await db.currencies.get(code);
      if (!cur) throw new DataError('not-found');
      if (code === BASE_CURRENCY) throw new DataError('validation', { message: 'ارز پایه نرخ تبدیل ندارد' });
      await db.currencies.put(currencySchema.parse({ ...cur, lastRate: rate }));
    }),
  );
}

export function removeCurrency(db: PayToolsDB, code: string): Promise<void> {
  return withDataErrors(() =>
    db.transaction('rw', db.currencies, db.transactions, async () => {
      if (code === BASE_CURRENCY) throw new DataError('conflict', { message: 'ارز پایه قابل حذف نیست' });
      if (await usedBy(db, code)) throw new DataError('conflict', { message: 'برای این ارز تراکنش ثبت شده و حذف نمی‌شود' });
      await db.currencies.delete(code);
    }),
  );
}
