import Dexie from 'dexie';
import { categorySchema, currencySchema, settingsSchema } from '@/domain/schemas';
import { createDb, onDbEvent } from './db';
import { DEFAULT_SETTINGS } from './seed';
import { createTestDb } from './test-utils';

describe('db v1 + seed', () => {
  it('fresh db has 16 categories, 3 currencies and default settings', async () => {
    const db = createTestDb();
    expect(await db.categories.count()).toBe(16);
    expect((await db.currencies.toArray()).map((c) => c.code).sort()).toEqual(['EUR', 'IRR', 'USD']);
    const rows = await db.settings.toArray();
    expect(Object.fromEntries(rows.map((r) => [r.key, r.value]))).toEqual(DEFAULT_SETTINGS);
    expect(await db.categories.where('type').equals('income').count()).toBe(6);
  });

  it('seed data passes the domain schemas', async () => {
    const db = createTestDb();
    for (const c of await db.categories.toArray()) expect(categorySchema.safeParse(c).success).toBe(true);
    for (const c of await db.currencies.toArray()) expect(currencySchema.safeParse(c).success).toBe(true);
    expect(settingsSchema.safeParse(DEFAULT_SETTINGS).success).toBe(true);
  });

  it('seed runs only once (reopen keeps user edits)', async () => {
    const db = createTestDb();
    await db.categories.update('cat-food', { name: 'غذا' });
    db.close();
    const again = createDb(db.name);
    expect(await again.categories.count()).toBe(16);
    expect((await again.categories.get('cat-food'))?.name).toBe('غذا');
    again.close();
  });

  it('newer version opened elsewhere closes this connection and emits versionchange', async () => {
    const db = createTestDb();
    await db.open();
    const events: string[] = [];
    const off = onDbEvent((e) => events.push(e));
    const newer = new Dexie(db.name);
    newer.version(2).stores({ transactions: 'id, date' });
    await newer.open();
    expect(events).toContain('versionchange');
    expect(db.isOpen()).toBe(false);
    off();
    newer.close();
  });
});
