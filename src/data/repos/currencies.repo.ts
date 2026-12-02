import { BASE_CURRENCY, currencySchema } from '@/domain/schemas';
import type { Currency } from '@/domain/types';
import type { PayToolsDB } from '../db';
import { DataError, withDataErrors } from '../errors';

export function upsertCurrency(db: PayToolsDB, c: Currency): Promise<void> {
  return withDataErrors(async () => {
    await db.currencies.put(currencySchema.parse(c));
  });
}

export function setLastRate(db: PayToolsDB, code: string, rate: number): Promise<void> {
  return withDataErrors(() =>
    db.transaction('rw', db.currencies, async () => {
      const cur = await db.currencies.get(code);
      if (!cur) throw new DataError('not-found');
      await db.currencies.put(currencySchema.parse({ ...cur, lastRate: rate }));
    }),
  );
}

export function removeCurrency(db: PayToolsDB, code: string): Promise<void> {
  return withDataErrors(() =>
    db.transaction('rw', db.currencies, db.transactions, async () => {
      if (code === BASE_CURRENCY) throw new DataError('conflict', { message: 'ارز پایه قابل حذف نیست' });
      const used = (await db.transactions.toArray()).some((t) => t.currency === code);
      if (used) throw new DataError('conflict', { message: 'برای این ارز تراکنش ثبت شده و حذف نمی‌شود' });
      await db.currencies.delete(code);
    }),
  );
}
