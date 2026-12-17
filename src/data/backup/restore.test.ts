import { createTestDb } from '../test-utils';
import type { PayToolsDB } from '../db';
import { createTransaction, softDeleteTransaction, updateTransaction } from '../repos/transactions.repo';
import { setCategoryBudget, setOverallBudget } from '../repos/budgets.repo';
import { removeCategory } from '../repos/categories.repo';
import { setSetting } from '../repos/settings.repo';
import { readBackupData, serializeBackup } from './serialize';
import { parseBackup } from './validate';
import { MAX_SNAPSHOTS, createSnapshot, deleteSnapshot, ensureDailySnapshot, getSnapshot, listSnapshots, restoreBackup, restoreSnapshot, wipeAllData } from './restore';

const OPTS = { appVersion: '1.0.0' };
const at = (iso: string) => new Date(iso);

async function populate(db: PayToolsDB) {
  const base = { type: 'expense' as const, reason: 'خرید ‌نان ي ك', categoryId: 'cat-food', date: '2026-11-29' };
  await createTransaction(db, { ...base, id: 'a', amount: 1200000, currency: 'IRR', rate: null });
  await createTransaction(db, { ...base, id: 'b', amount: 5, currency: 'USD', rate: 950010 });
  await updateTransaction(db, 'b', { amount: 7 });
  await createTransaction(db, { ...base, id: 'c', amount: 9, currency: 'EUR', rate: 1000000, categoryId: 'cat-bills' });
  await softDeleteTransaction(db, 'c');
  await setOverallBudget(db, 7000);
  await setCategoryBudget(db, 'cat-bills', 100);
  await removeCategory(db, 'cat-bills');
  await setSetting(db, 'calendar', 'gregorian');
  await setSetting(db, 'initialBalance', 5_000_000);
}

/** Data as the user sees it: restore stamps lastBackupAt, so it is compared separately. */
const comparable = async (db: PayToolsDB) => {
  const d = await readBackupData(db);
  const { lastBackupAt: _l, ...settings } = d.settings;
  return { ...d, settings };
};

describe('restoreBackup', () => {
  it('export → wipe → import gives identical data (deep comparison, soft-deleted and archived rows included)', async () => {
    const a = createTestDb();
    await populate(a);
    const before = await comparable(a);
    const { file } = await serializeBackup(await readBackupData(a), { ...OPTS, now: at('2026-12-15T08:00:00Z') });

    await wipeAllData(a, at('2026-12-15T09:00:00Z'));
    expect((await a.transactions.count())).toBe(0);
    await restoreBackup(a, file, { now: at('2026-12-15T10:00:00Z'), source: 'file' });
    expect(await comparable(a)).toEqual(before);
    expect((await readBackupData(a)).settings.lastBackupAt).toBe('2026-12-15T08:00:00.000Z');
  });

  it('replaces (does not merge) the current data and works on a database that is already empty', async () => {
    const a = createTestDb();
    await populate(a);
    const { file } = await serializeBackup(await readBackupData(a), { ...OPTS, now: at('2026-12-15T08:00:00Z') });
    const b = createTestDb();
    await createTransaction(b, { id: 'only-in-b', type: 'income', reason: 'x', categoryId: 'cat-salary', date: '2026-01-01', amount: 1, currency: 'IRR', rate: null });
    await restoreBackup(b, file, { now: at('2026-12-15T10:00:00Z'), source: 'file' });
    expect((await b.transactions.toArray()).map((t) => t.id).sort()).toEqual(['a', 'b', 'c']);

    const empty = createTestDb();
    await Promise.all(['transactions', 'categories', 'currencies', 'budgets', 'settings'].map((t) => empty.table(t).clear()));
    await restoreBackup(empty, file, { now: at('2026-12-15T10:00:00Z'), source: 'file' });
    expect(await comparable(empty)).toEqual(await comparable(a));
  });

  it('keeps this device’s theme', async () => {
    const a = createTestDb();
    const { file } = await serializeBackup(await readBackupData(a), { ...OPTS, now: at('2026-12-15T08:00:00Z') });
    await a.settings.put({ key: 'theme', value: 'dark' });
    await restoreBackup(a, file, { now: at('2026-12-15T10:00:00Z'), source: 'file' });
    expect((await a.settings.get('theme'))?.value).toBe('dark');
  });

  it('takes a before-restore snapshot holding the previous data', async () => {
    const a = createTestDb();
    await populate(a);
    const prev = await readBackupData(a);
    const b = createTestDb();
    const { file } = await serializeBackup(await readBackupData(b), { ...OPTS, now: at('2026-12-15T08:00:00Z') });
    await restoreBackup(a, file, { now: at('2026-12-15T10:00:00Z'), source: 'file' });
    const [s] = await listSnapshots(a);
    expect(s).toMatchObject({ reason: 'before-restore', createdAt: '2026-12-15T10:00:00.000Z' });
    const parsed = await parseBackup((await getSnapshot(a, s!.id))!.payload);
    if (!parsed.ok) throw new Error(parsed.message);
    expect(parsed.file.data).toEqual(prev);
  });

  it('is all-or-nothing: a failure in the middle of the replacement leaves the previous data untouched', async () => {
    const a = createTestDb();
    await populate(a);
    const before = await readBackupData(a);
    const { file } = await serializeBackup(await readBackupData(createTestDb()), { ...OPTS, now: at('2026-12-15T08:00:00Z') });
    const boom = vi.spyOn(a.budgets, 'bulkAdd').mockRejectedValue(new Error('disk full'));
    await expect(restoreBackup(a, file, { now: at('2026-12-15T10:00:00Z'), source: 'file' })).rejects.toBeTruthy();
    boom.mockRestore();
    expect(await readBackupData(a)).toEqual(before);
  });

  it('does not restore at all when the safety snapshot cannot be saved', async () => {
    const a = createTestDb();
    await populate(a);
    const before = await readBackupData(a);
    const { file } = await serializeBackup(await readBackupData(createTestDb()), { ...OPTS, now: at('2026-12-15T08:00:00Z') });
    const spy = vi.spyOn(a.snapshots, 'add').mockRejectedValue(new DOMException('full', 'QuotaExceededError'));
    await expect(restoreBackup(a, file, { now: at('2026-12-15T10:00:00Z'), source: 'file' })).rejects.toMatchObject({ code: 'quota' });
    spy.mockRestore();
    expect(await readBackupData(a)).toEqual(before);
  });

  it('a file claiming to be exported in the future cannot push lastBackupAt past now', async () => {
    const a = createTestDb();
    const { file } = await serializeBackup(await readBackupData(a), { ...OPTS, now: at('2099-01-01T00:00:00Z') });
    await restoreBackup(a, file, { now: at('2026-12-15T10:00:00Z'), source: 'file' });
    expect((await readBackupData(a)).settings.lastBackupAt).toBe('2026-12-15T10:00:00.000Z');
  });

  it('restoring a snapshot does not pretend an external backup was made', async () => {
    const a = createTestDb();
    await setSetting(a, 'lastBackupAt', '2026-12-01T00:00:00.000Z');
    const snap = await createSnapshot(a, 'manual', at('2026-12-10T00:00:00Z'));
    await restoreSnapshot(a, snap.id, { now: at('2026-12-15T00:00:00Z') });
    expect((await readBackupData(a)).settings.lastBackupAt).toBe('2026-12-01T00:00:00.000Z');
  });
});

describe('snapshots', () => {
  it('keeps at most 10 and drops daily first, then manual, then before-restore (oldest first)', async () => {
    const a = createTestDb();
    const day = (n: number) => at(`2026-12-${String(n).padStart(2, '0')}T00:00:00Z`);
    const restoreOld = await createSnapshot(a, 'before-restore', day(1));
    const manualOld = await createSnapshot(a, 'manual', day(2));
    for (let i = 3; i < 11; i++) await createSnapshot(a, 'daily', day(i)); // 8 dailies → 10 total
    expect(await a.snapshots.count()).toBe(MAX_SNAPSHOTS);

    await createSnapshot(a, 'manual', day(20));
    const rows = await listSnapshots(a);
    expect(rows).toHaveLength(MAX_SNAPSHOTS);
    expect(rows.map((r) => r.id)).toContain(restoreOld.id);
    expect(rows.map((r) => r.id)).toContain(manualOld.id);
    expect(rows.filter((r) => r.reason === 'daily')).toHaveLength(7); // the oldest daily went
    expect(rows.find((r) => r.createdAt.startsWith('2026-12-03'))).toBeUndefined();
  });

  it('a new daily snapshot never pushes out a recent before-restore while a daily or manual one exists', async () => {
    const a = createTestDb();
    for (let i = 1; i <= 5; i++) await createSnapshot(a, 'before-restore', at(`2026-12-0${i}T00:00:00Z`));
    for (let i = 6; i <= 10; i++) await createSnapshot(a, 'daily', at(`2026-12-${String(i).padStart(2, '0')}T00:00:00Z`));
    await createSnapshot(a, 'daily', at('2026-12-11T00:00:00Z'));
    const rows = await listSnapshots(a);
    expect(rows.filter((r) => r.reason === 'before-restore')).toHaveLength(5);
    expect(rows).toHaveLength(MAX_SNAPSHOTS);
  });

  it('lists newest first and deletes one by id', async () => {
    const a = createTestDb();
    const s1 = await createSnapshot(a, 'manual', at('2026-12-01T00:00:00Z'));
    const s2 = await createSnapshot(a, 'manual', at('2026-12-02T00:00:00Z'));
    expect((await listSnapshots(a)).map((r) => r.id)).toEqual([s2.id, s1.id]);
    await deleteSnapshot(a, s2.id);
    expect((await listSnapshots(a)).map((r) => r.id)).toEqual([s1.id]);
  });
});

describe('ensureDailySnapshot', () => {
  it('makes one per day, and only when the data changed since the last snapshot', async () => {
    const a = createTestDb();
    expect(await ensureDailySnapshot(a, at('2026-12-10T08:00:00Z'))).toBe(true);
    expect(await ensureDailySnapshot(a, at('2026-12-10T20:00:00Z'))).toBe(false); // same day
    expect(await ensureDailySnapshot(a, at('2026-12-11T08:00:00Z'))).toBe(false); // nothing changed
    await createTransaction(a, { id: 'n', type: 'income', reason: 'x', categoryId: 'cat-salary', date: '2026-12-11', amount: 10, currency: 'IRR', rate: null });
    expect(await ensureDailySnapshot(a, at('2026-12-11T09:00:00Z'))).toBe(true);
    expect(await a.snapshots.count()).toBe(2);
  });

  it('a lastBackupAt change alone is not a data change', async () => {
    const a = createTestDb();
    await ensureDailySnapshot(a, at('2026-12-10T08:00:00Z'));
    await setSetting(a, 'lastBackupAt', '2026-12-10T09:00:00.000Z');
    expect(await ensureDailySnapshot(a, at('2026-12-11T08:00:00Z'))).toBe(false);
  });

  it('never throws (a full disk must not break opening the app)', async () => {
    const a = createTestDb();
    vi.spyOn(a.snapshots, 'add').mockRejectedValue(new DOMException('full', 'QuotaExceededError'));
    expect(await ensureDailySnapshot(a, at('2026-12-10T08:00:00Z'))).toBe(false);
  });
});

describe('wipeAllData', () => {
  it('snapshots first, then returns to the first-run state and keeps the theme', async () => {
    const a = createTestDb();
    await populate(a);
    await a.settings.put({ key: 'theme', value: 'dark' });
    await wipeAllData(a, at('2026-12-15T09:00:00Z'));
    expect(await a.transactions.count()).toBe(0);
    expect(await a.budgets.count()).toBe(0);
    const fresh = createTestDb();
    const strip = <T extends { createdAt: string; updatedAt: string }>(rows: T[]) => rows.map(({ createdAt: _c, updatedAt: _u, ...r }) => r);
    const [got, want] = [await comparable(a), await comparable(fresh)];
    expect(strip(got.categories)).toEqual(strip(want.categories));
    expect({ ...got, categories: 0 }).toEqual({ ...want, categories: 0 });
    expect((await a.settings.get('theme'))?.value).toBe('dark');
    const [s] = await listSnapshots(a);
    expect(s?.reason).toBe('before-restore');
  });

  it('does nothing when the safety snapshot fails', async () => {
    const a = createTestDb();
    await populate(a);
    vi.spyOn(a.snapshots, 'add').mockRejectedValue(new DOMException('full', 'QuotaExceededError'));
    await expect(wipeAllData(a, at('2026-12-15T09:00:00Z'))).rejects.toBeTruthy();
    expect(await a.transactions.count()).toBe(3);
  });
});
