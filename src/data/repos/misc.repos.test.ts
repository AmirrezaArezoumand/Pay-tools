import { createTestDb } from '../test-utils';
import { createTransaction } from './transactions.repo';
import {
  createCategory, listCategories, removeCategory, unarchiveCategory, updateCategory,
} from './categories.repo';
import { removeCurrency, setLastRate, upsertCurrency } from './currencies.repo';
import { listBudgets, setCategoryBudget, setOverallBudget } from './budgets.repo';
import { getSettings, setSetting } from './settings.repo';
import { DEFAULT_SETTINGS } from '../seed';

const tx = (over = {}) => ({ id: 't1', type: 'expense' as const, amount: 100, currency: 'IRR', rate: null, reason: 'r', categoryId: 'cat-food', date: '2026-11-29', ...over });

describe('categories', () => {
  it('create appends order and validates', async () => {
    const db = createTestDb();
    const c = await createCategory(db, { type: 'expense', name: 'حیوانات', color: '#112233', icon: 'paw-print' });
    expect(c).toMatchObject({ order: 16, rev: 1, archived: 0, deleted: 0 });
    await expect(createCategory(db, { type: 'expense', name: 'x', color: 'red', icon: 'a' })).rejects.toMatchObject({ code: 'validation' });
  });
  it('duplicate name in same type (normalized) → conflict; same name other type ok', async () => {
    const db = createTestDb();
    await expect(createCategory(db, { type: 'expense', name: ' خوراک ', color: '#112233', icon: 'a' })).rejects.toMatchObject({ code: 'conflict' });
    await expect(createCategory(db, { type: 'income', name: 'خوراک', color: '#112233', icon: 'a' })).resolves.toBeDefined();
  });
  it('update renames, rev+1; rename into a duplicate → conflict', async () => {
    const db = createTestDb();
    expect(await updateCategory(db, 'cat-food', { name: 'غذا' })).toMatchObject({ name: 'غذا', rev: 2 });
    await expect(updateCategory(db, 'cat-food', { name: 'قبوض' })).rejects.toMatchObject({ code: 'conflict' });
    await expect(updateCategory(db, 'nope', { name: 'q' })).rejects.toMatchObject({ code: 'not-found' });
  });
  it('removing a category with transactions archives it (even if the tx is soft-deleted)', async () => {
    const db = createTestDb();
    await createTransaction(db, tx());
    expect(await removeCategory(db, 'cat-food')).toBe('archived');
    expect((await db.transactions.get('t1'))?.categoryId).toBe('cat-food');
    expect((await listCategories(db)).some((c) => c.id === 'cat-food')).toBe(false);
    expect((await listCategories(db, { includeArchived: true })).some((c) => c.id === 'cat-food')).toBe(true);
    await unarchiveCategory(db, 'cat-food');
    expect((await listCategories(db)).some((c) => c.id === 'cat-food')).toBe(true);
  });
  it('removing an unused category soft-deletes it', async () => {
    const db = createTestDb();
    expect(await removeCategory(db, 'cat-gift')).toBe('deleted');
    expect((await listCategories(db, { includeArchived: true })).some((c) => c.id === 'cat-gift')).toBe(false);
    expect((await db.categories.get('cat-gift'))?.deleted).toBe(1);
  });
  it('list filters by type and sorts by order', async () => {
    const list = await listCategories(createTestDb(), { type: 'income' });
    expect(list).toHaveLength(6);
    expect(list.map((c) => c.order)).toEqual([...list.map((c) => c.order)].sort((a, b) => a - b));
  });
});

describe('currencies', () => {
  it('upsert and setLastRate', async () => {
    const db = createTestDb();
    await upsertCurrency(db, { code: 'AED', name: 'درهم', symbol: 'د.إ', decimals: 2, lastRate: null });
    await setLastRate(db, 'AED', 260000);
    expect((await db.currencies.get('AED'))?.lastRate).toBe(260000);
    await expect(setLastRate(db, 'XXX', 1)).rejects.toMatchObject({ code: 'not-found' });
    await expect(setLastRate(db, 'AED', 1.5)).rejects.toMatchObject({ code: 'validation' });
    await expect(upsertCurrency(db, { code: 'bad', name: 'x', symbol: '', decimals: 2, lastRate: null })).rejects.toMatchObject({ code: 'validation' });
  });
  it('cannot remove IRR or a currency with transactions', async () => {
    const db = createTestDb();
    await expect(removeCurrency(db, 'IRR')).rejects.toMatchObject({ code: 'conflict' });
    await createTransaction(db, tx({ id: 'u', currency: 'USD', rate: 950000 }));
    await expect(removeCurrency(db, 'USD')).rejects.toMatchObject({ code: 'conflict' });
    await removeCurrency(db, 'EUR');
    expect(await db.currencies.get('EUR')).toBeUndefined();
  });
});

describe('budgets', () => {
  it('overall: set twice → one active, rev 2; null clears', async () => {
    const db = createTestDb();
    await setOverallBudget(db, 1000);
    await setOverallBudget(db, 1000);
    let b = await listBudgets(db);
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ categoryId: null, limit: 1000, rev: 2 });
    await setOverallBudget(db, 2000);
    expect((await listBudgets(db))[0]!.limit).toBe(2000);
    await setOverallBudget(db, null);
    expect(await listBudgets(db)).toEqual([]);
    await setOverallBudget(db, 500); // re-enabling reuses the record
    b = await listBudgets(db);
    expect(b).toHaveLength(1);
    expect(await db.budgets.count()).toBe(1);
  });
  it('category budget; unknown category → not-found; bad limit → validation', async () => {
    const db = createTestDb();
    await setCategoryBudget(db, 'cat-food', 700);
    expect((await listBudgets(db))[0]).toMatchObject({ categoryId: 'cat-food', limit: 700 });
    await expect(setCategoryBudget(db, 'nope', 1)).rejects.toMatchObject({ code: 'not-found' });
    await expect(setCategoryBudget(db, 'cat-food', 0)).rejects.toMatchObject({ code: 'validation' });
    await setCategoryBudget(db, 'cat-food', null);
    expect(await listBudgets(db)).toEqual([]);
  });
});

describe('settings', () => {
  it('defaults, set, validation', async () => {
    const db = createTestDb();
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
    await setSetting(db, 'calendar', 'gregorian');
    expect((await getSettings(db)).calendar).toBe('gregorian');
    await expect(setSetting(db, 'initialBalance', 1.5)).rejects.toMatchObject({ code: 'validation' });
    await expect(setSetting(db, 'theme', 'neon' as never)).rejects.toMatchObject({ code: 'validation' });
  });
  it('missing keys fall back to defaults', async () => {
    const db = createTestDb();
    await db.settings.delete('theme');
    expect((await getSettings(db)).theme).toBe('system');
  });
});
