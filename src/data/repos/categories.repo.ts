import { normalizeReason } from '@/domain/duplicates';
import { categorySchema } from '@/domain/schemas';
import type { Category, TxType } from '@/domain/types';
import { nowISO } from '../clock';
import type { PayToolsDB } from '../db';
import { DataError, withDataErrors } from '../errors';

type Editable = Pick<Category, 'name' | 'color' | 'icon' | 'order'>;

const nameTaken = async (db: PayToolsDB, type: TxType, name: string, exceptId?: string) => {
  const key = normalizeReason(name);
  const rows = await db.categories.where('type').equals(type).toArray();
  return rows.some((c) => c.deleted === 0 && c.id !== exceptId && normalizeReason(c.name) === key);
};

export function createCategory(db: PayToolsDB, input: Pick<Category, 'type' | 'name' | 'color' | 'icon'>): Promise<Category> {
  return withDataErrors(() =>
    db.transaction('rw', db.categories, async () => {
      const now = nowISO();
      const maxOrder = (await db.categories.toArray()).reduce((m, c) => Math.max(m, c.order), -1);
      const record = categorySchema.parse({
        ...input, id: crypto.randomUUID(), order: maxOrder + 1, archived: 0,
        createdAt: now, updatedAt: now, rev: 1, deleted: 0,
      }) as Category;
      if (await nameTaken(db, record.type, record.name)) throw new DataError('conflict', { message: 'دسته‌ای با این نام وجود دارد' });
      await db.categories.add(record);
      return record;
    }),
  );
}

export function updateCategory(db: PayToolsDB, id: string, patch: Partial<Editable>): Promise<Category> {
  return withDataErrors(() =>
    db.transaction('rw', db.categories, async () => {
      const cur = await db.categories.get(id);
      if (!cur || cur.deleted === 1) throw new DataError('not-found');
      const allowed: Partial<Editable> = {};
      for (const k of ['name', 'color', 'icon', 'order'] as const) if (k in patch) (allowed as Record<string, unknown>)[k] = patch[k];
      const next = categorySchema.parse({ ...cur, ...allowed, updatedAt: nowISO(), rev: cur.rev + 1 }) as Category;
      if (await nameTaken(db, next.type, next.name, id)) throw new DataError('conflict', { message: 'دسته‌ای با این نام وجود دارد' });
      await db.categories.put(next);
      return next;
    }),
  );
}

/** A category that has (or ever had) transactions is archived, never deleted — history keeps its name. */
export function removeCategory(db: PayToolsDB, id: string): Promise<'archived' | 'deleted'> {
  return withDataErrors(() =>
    db.transaction('rw', db.categories, db.transactions, db.budgets, async () => {
      const cur = await db.categories.get(id);
      if (!cur || cur.deleted === 1) throw new DataError('not-found');
      const used = (await db.transactions.where('categoryId').equals(id).count()) > 0;
      const base = { ...cur, updatedAt: nowISO(), rev: cur.rev + 1 };
      await db.categories.put(used ? { ...base, archived: 1 } : { ...base, deleted: 1 });
      if (!used) {
        const budget = (await db.budgets.toArray()).find((b) => b.categoryId === id && b.deleted === 0);
        if (budget) await db.budgets.put({ ...budget, deleted: 1, updatedAt: base.updatedAt, rev: budget.rev + 1 });
      }
      return used ? 'archived' : 'deleted';
    }),
  );
}

export function unarchiveCategory(db: PayToolsDB, id: string): Promise<void> {
  return withDataErrors(() =>
    db.transaction('rw', db.categories, async () => {
      const cur = await db.categories.get(id);
      if (!cur || cur.deleted === 1) throw new DataError('not-found');
      if (cur.archived === 0) return;
      await db.categories.put({ ...cur, archived: 0, updatedAt: nowISO(), rev: cur.rev + 1 });
    }),
  );
}

export function listCategories(db: PayToolsDB, opts: { type?: TxType; includeArchived?: boolean } = {}): Promise<Category[]> {
  return withDataErrors(async () => {
    const rows = await db.categories.toArray();
    return rows
      .filter((c) => c.deleted === 0 && (opts.includeArchived || c.archived === 0) && (!opts.type || c.type === opts.type))
      .sort((a, b) => a.order - b.order);
  });
}

/** Swaps the order of a category with its visible neighbour (same type, not archived). No-op at either end. */
export function moveCategory(db: PayToolsDB, id: string, dir: 'up' | 'down'): Promise<void> {
  return withDataErrors(() =>
    db.transaction('rw', db.categories, async () => {
      const cur = await db.categories.get(id);
      if (!cur || cur.deleted === 1) throw new DataError('not-found');
      const list = (await db.categories.where('type').equals(cur.type).toArray())
        .filter((c) => c.deleted === 0 && c.archived === 0)
        .sort((a, b) => a.order - b.order);
      const i = list.findIndex((c) => c.id === id);
      const other = list[dir === 'up' ? i - 1 : i + 1];
      if (i < 0 || !other) return;
      const now = nowISO();
      await db.categories.bulkPut([
        { ...cur, order: other.order, updatedAt: now, rev: cur.rev + 1 },
        { ...other, order: cur.order, updatedAt: now, rev: other.rev + 1 },
      ]);
    }),
  );
}

/** True when any transaction (even a deleted one) uses the category — then removing it archives instead. */
export function categoryInUse(db: PayToolsDB, id: string): Promise<boolean> {
  return withDataErrors(async () => (await db.transactions.where('categoryId').equals(id).count()) > 0);
}
