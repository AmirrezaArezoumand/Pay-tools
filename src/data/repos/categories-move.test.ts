import { createTestDb } from '../test-utils';
import { createCategory, listCategories, moveCategory, removeCategory } from './categories.repo';

const names = async (db: ReturnType<typeof createTestDb>, type: 'expense' | 'income') => (await listCategories(db, { type })).map((c) => c.id);

describe('moveCategory', () => {
  it('swaps a category with its neighbour of the same type and bumps rev on both', async () => {
    const db = createTestDb();
    const before = await names(db, 'expense');
    await moveCategory(db, before[1]!, 'up');
    const after = await names(db, 'expense');
    expect(after.slice(0, 3)).toEqual([before[1], before[0], before[2]]);
    expect((await db.categories.get(before[0]!))!.rev).toBe(2);
    await moveCategory(db, before[1]!, 'down');
    expect(await names(db, 'expense')).toEqual(before);
  });

  it('does nothing at the ends and never crosses into the other type', async () => {
    const db = createTestDb();
    const exp = await names(db, 'expense');
    const inc = await names(db, 'income');
    await moveCategory(db, exp[0]!, 'up');
    await moveCategory(db, exp[exp.length - 1]!, 'down');
    await moveCategory(db, inc[0]!, 'up');
    expect(await names(db, 'expense')).toEqual(exp);
    expect(await names(db, 'income')).toEqual(inc);
    expect((await db.categories.get(exp[0]!))!.rev).toBe(1); // untouched
  });

  it('skips archived neighbours (they are not shown in the list being reordered)', async () => {
    const db = createTestDb();
    const exp = await names(db, 'expense');
    await db.transactions.add({ id: 't', type: 'expense', amount: 1, currency: 'IRR', rate: null, baseAmount: 1, reason: 'r', categoryId: exp[1]!, date: '2026-12-01', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', rev: 1, deleted: 0 });
    expect(await removeCategory(db, exp[1]!)).toBe('archived');
    await moveCategory(db, exp[2]!, 'up');
    expect((await names(db, 'expense')).slice(0, 2)).toEqual([exp[2], exp[0]]);
  });

  it('rejects a missing category', async () => {
    await expect(moveCategory(createTestDb(), 'nope', 'up')).rejects.toMatchObject({ code: 'not-found' });
    const db = createTestDb();
    const c = await createCategory(db, { type: 'expense', name: 'جدید', color: '#112233', icon: 'x' });
    await moveCategory(db, c.id, 'up'); // last → second to last
    const list = await names(db, 'expense');
    expect(list[list.length - 2]).toBe(c.id);
  });
});
