import { budgetSchema } from '@/domain/schemas';
import type { Budget } from '@/domain/types';
import { nowISO } from '../clock';
import type { PayToolsDB } from '../db';
import { DataError, withDataErrors } from '../errors';

/** One record per scope (overall = categoryId null); clearing soft-deletes, re-setting revives the same record. */
function setBudget(db: PayToolsDB, categoryId: string | null, limit: number | null): Promise<void> {
  return withDataErrors(() =>
    db.transaction('rw', db.budgets, db.categories, async () => {
      if (categoryId !== null) {
        const cat = await db.categories.get(categoryId);
        if (!cat || cat.deleted === 1) throw new DataError('not-found');
      }
      const cur = (await db.budgets.toArray()).find((b) => b.categoryId === categoryId);
      const now = nowISO();
      if (limit === null) {
        if (cur && cur.deleted === 0) await db.budgets.put({ ...cur, deleted: 1, updatedAt: now, rev: cur.rev + 1 });
        return;
      }
      const next = budgetSchema.parse(
        cur
          ? { ...cur, limit, deleted: 0, updatedAt: now, rev: cur.rev + 1 }
          : { id: crypto.randomUUID(), categoryId, limit, createdAt: now, updatedAt: now, rev: 1, deleted: 0 },
      ) as Budget;
      await db.budgets.put(next);
    }),
  );
}

export const setOverallBudget = (db: PayToolsDB, limit: number | null) => setBudget(db, null, limit);
export const setCategoryBudget = (db: PayToolsDB, categoryId: string, limit: number | null) => setBudget(db, categoryId, limit);

export function listBudgets(db: PayToolsDB): Promise<Budget[]> {
  return withDataErrors(async () => (await db.budgets.toArray()).filter((b) => b.deleted === 0));
}
