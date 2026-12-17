import Dexie from 'dexie';
import { backupFileSchema } from '@/domain/schemas';
import { BACKUP_FORMAT, backupFileName, canonicalJson, serializeBackup, sha256Hex, type BackupData } from './serialize';
import { parseBackup } from './validate';
import { createTestDb } from '../test-utils';
import { createTransaction, softDeleteTransaction } from '../repos/transactions.repo';
import { setOverallBudget } from '../repos/budgets.repo';
import { readBackupData } from './serialize';

const NOW = new Date('2026-12-15T10:20:30.000Z');
const OPTS = { now: NOW, appVersion: '1.0.0' };

async function sampleData(): Promise<BackupData> {
  const db = createTestDb();
  const base = { type: 'expense' as const, reason: 'r', categoryId: 'cat-food', date: '2026-11-29' };
  await createTransaction(db, { ...base, id: 'a', amount: 1200000, currency: 'IRR', rate: null });
  await createTransaction(db, { ...base, id: 'b', amount: 5, currency: 'USD', rate: 950010 });
  await createTransaction(db, { ...base, id: 'c', amount: 9, currency: 'EUR', rate: 1000000, categoryId: 'cat-bills' });
  await softDeleteTransaction(db, 'c');
  await setOverallBudget(db, 7000);
  return readBackupData(db);
}

describe('canonicalJson / sha256Hex', () => {
  it('orders keys so that the checksum does not depend on key order', async () => {
    expect(canonicalJson({ b: 1, a: [{ d: 1, c: 2 }] })).toBe('{"a":[{"c":2,"d":1}],"b":1}');
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('backupFileName', () => {
  it('uses the display calendar', () => {
    expect(backupFileName(new Date(2026, 11, 15, 12), 'jalali')).toBe('paytools-backup-1405-09-24.json');
    expect(backupFileName(new Date(2026, 11, 15, 12), 'gregorian')).toBe('paytools-backup-2026-12-15.json');
  });
});

describe('serializeBackup → parseBackup', () => {
  it('round-trips without changing a single field (soft-deleted rows included, theme excluded)', async () => {
    const data = await sampleData();
    const { file, text } = await serializeBackup(data, OPTS);
    expect(file.format).toBe(BACKUP_FORMAT);
    expect(file.exportedAt).toBe(NOW.toISOString());
    expect(file.data.settings).not.toHaveProperty('theme');
    expect(file.data.transactions.some((t) => t.deleted === 1)).toBe(true);
    expect(backupFileSchema.safeParse(JSON.parse(text)).success).toBe(true);
    const r = await parseBackup(text);
    if (!r.ok) throw new Error(r.message);
    expect(r.file.data).toEqual(file.data);
    expect(r.summary).toMatchObject({ transactions: 2, deletedTransactions: 1, from: '2026-11-29', to: '2026-11-29' });
  });

  it('is not affected by a UTF-8 BOM, pretty printing or key order', async () => {
    const { file } = await serializeBackup(await sampleData(), OPTS);
    const shuffled = { data: file.data, checksum: file.checksum, exportedAt: file.exportedAt, appVersion: file.appVersion, schemaVersion: 1, format: file.format };
    expect((await parseBackup('﻿' + JSON.stringify(shuffled, null, 4))).ok).toBe(true);
  });
});

describe('serializeBackup is lenient, readBackupData is consistent', () => {
  it('still produces a file (and so a safety snapshot) when the user’s own data breaks a rule', async () => {
    const data = await sampleData();
    data.transactions[0]!.categoryId = 'gone';
    await expect(serializeBackup(data, OPTS)).resolves.toBeTruthy();
  });

  it('reads all five tables inside one transaction', async () => {
    const db = createTestDb();
    const seen: unknown[] = [];
    for (const t of ['transactions', 'categories', 'currencies', 'budgets', 'settings'] as const) {
      const orig = db[t].toArray.bind(db[t]);
      vi.spyOn(db[t], 'toArray').mockImplementation((...a: []) => { seen.push(Dexie.currentTransaction); return orig(...a); });
    }
    await readBackupData(db);
    expect(seen).toHaveLength(5);
    expect(new Set(seen).size).toBe(1);
    expect(seen[0]).toBeTruthy();
  });
});

describe('parseBackup rejects (and never throws)', () => {
  const reason = async (text: string) => {
    const r = await parseBackup(text);
    return r.ok ? 'ok' : r.reason;
  };
  const mutate = async (fn: (f: any) => void) => {
    const { file } = await serializeBackup(await sampleData(), OPTS);
    const copy = JSON.parse(JSON.stringify(file));
    fn(copy);
    return JSON.stringify(copy);
  };
  /** Same edit, but with a checksum recomputed by whoever tampered with the file. */
  const forge = async (fn: (d: any) => void) => {
    const { file } = await serializeBackup(await sampleData(), OPTS);
    const copy = JSON.parse(JSON.stringify(file));
    fn(copy.data);
    copy.checksum = await sha256Hex(canonicalJson(copy.data));
    return JSON.stringify(copy);
  };

  it.each([
    ['empty file', ''],
    ['whitespace only', '  \n '],
    ['truncated JSON', '{"format":"paytools-backup","schemaVersion":1,"data":{"transac'],
    ['not JSON at all', 'hello'],
  ])('%s → not-json', async (_n, text) => expect(await reason(text)).toBe('not-json'));

  it.each([
    ['{}', '{}'],
    ['array', '[]'],
    ['null', 'null'],
    ['a number', '42'],
    ['another app’s file', '{"format":"other","schemaVersion":1}'],
  ])('%s → wrong-format', async (_n, text) => expect(await reason(text)).toBe('wrong-format'));

  it('a file larger than 25 MB → too-large, before parsing', async () => {
    expect(await reason('x'.repeat(25 * 1024 * 1024 + 1))).toBe('too-large');
  });

  it('a newer schemaVersion → newer-version with the agreed message', async () => {
    const r = await parseBackup(await mutate((f) => { f.schemaVersion = 2; }));
    expect(r).toMatchObject({ ok: false, reason: 'newer-version', message: 'این فایل با نسخه جدیدتر برنامه ساخته شده' });
  });

  it('one changed byte in data → bad-checksum', async () => {
    expect(await reason(await mutate((f) => { f.data.transactions[0].reason = 'x'; }))).toBe('bad-checksum');
  });

  it('a missing or malformed checksum → bad-checksum / invalid-data, never ok', async () => {
    expect(await reason(await mutate((f) => { delete f.checksum; }))).not.toBe('ok');
    expect(await reason(await mutate((f) => { f.checksum = 'zz'; }))).not.toBe('ok');
  });

  it('missing data section → invalid-data', async () => {
    expect(await reason(await mutate((f) => { delete f.data; }))).toBe('invalid-data');
  });

  it('forged checksum + unknown category → invalid-data', async () => {
    expect(await reason(await forge((d) => { d.transactions[0].categoryId = 'nope'; }))).toBe('invalid-data');
  });
  it('forged checksum + unknown currency → invalid-data', async () => {
    expect(await reason(await forge((d) => { d.transactions.find((t: any) => t.currency === 'USD').currency = 'XYZ'; }))).toBe('invalid-data');
  });
  it('forged checksum + baseAmount that does not match amount × rate → invalid-data', async () => {
    expect(await reason(await forge((d) => { d.transactions.find((t: any) => t.currency === 'USD').baseAmount += 1; }))).toBe('invalid-data');
  });
  it('forged checksum + two active overall budgets → invalid-data', async () => {
    expect(await reason(await forge((d) => { d.budgets.push({ ...d.budgets[0], id: 'dup' }); }))).toBe('invalid-data');
  });
  it('forged checksum + a budget for a category that is not in the file → invalid-data', async () => {
    expect(await reason(await forge((d) => { d.budgets.push({ ...d.budgets[0], id: 'orphan', categoryId: 'nope' }); }))).toBe('invalid-data');
  });
  it('forged checksum + two active budgets for the same category → invalid-data', async () => {
    expect(await reason(await forge((d) => { d.budgets.push({ ...d.budgets[0], id: 'c1', categoryId: 'cat-food' }, { ...d.budgets[0], id: 'c2', categoryId: 'cat-food' }); }))).toBe('invalid-data');
  });
  it('a deleted duplicate budget for a category is fine (history of cleared caps)', async () => {
    expect(await reason(await forge((d) => { d.budgets.push({ ...d.budgets[0], id: 'c1', categoryId: 'cat-food', deleted: 0 }, { ...d.budgets[0], id: 'c2', categoryId: 'cat-food', deleted: 1 }); }))).toBe('ok');
  });
  it('forged checksum + duplicate transaction ids → invalid-data', async () => {
    expect(await reason(await forge((d) => { d.transactions.push({ ...d.transactions[0] }); }))).toBe('invalid-data');
  });
  it('forged checksum + IRR removed → missing-base-currency', async () => {
    expect(await reason(await forge((d) => { d.currencies = d.currencies.filter((c: any) => c.code !== 'IRR'); }))).toBe('missing-base-currency');
  });
  it('forged checksum + IRR with decimals ≠ 0 → missing-base-currency', async () => {
    expect(await reason(await forge((d) => { d.currencies.find((c: any) => c.code === 'IRR').decimals = 2; }))).toBe('missing-base-currency');
  });

  it('dangerous keys never pollute prototypes and are dropped', async () => {
    const { file } = await serializeBackup(await sampleData(), OPTS);
    const text = JSON.stringify(file).replace('"reason":"r"', '"reason":"r","__proto__":{"polluted":1},"constructor":{"x":1}');
    // changing the data without fixing the checksum is a checksum failure…
    expect(await reason(text)).toBe('bad-checksum');
    // …and a forger who fixes it still cannot pollute anything or smuggle the keys in.
    const raw = JSON.parse(text);
    raw.checksum = await sha256Hex(canonicalJson(raw.data));
    const r = await parseBackup(JSON.stringify(raw));
    expect(({} as any).polluted).toBeUndefined();
    if (r.ok) expect(Object.keys(r.file.data.transactions[0]!)).not.toContain('constructor');
  });

  it('a 100 000-character reason is rejected by the field limits, not crashed on', async () => {
    expect(await reason(await forge((d) => { d.transactions[0].reason = 'ا'.repeat(100_000); }))).toBe('invalid-data');
  });

  it('the invalid-data message names the first problem in Persian', async () => {
    const r = await parseBackup(await forge((d) => { d.transactions[0].categoryId = 'nope'; }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/[؀-ۿ]/);
  });
});
