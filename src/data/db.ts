/**
 * IndexedDB schema (Dexie). Only repos and hooks import this file — never components.
 *
 * Adding a migration later:
 *   1. Keep every existing `version(n)` block unchanged.
 *   2. Add `this.version(n + 1).stores({ ...changed tables only }).upgrade(async (tx) => { ... })`.
 *   3. An upgrade reshapes data; it must NOT bump `rev`/`updatedAt` (it is not a user edit).
 *   4. Add a test like migrations.test.ts that opens a v(n) database with data and reopens it as v(n + 1).
 */
import Dexie, { type Table } from 'dexie';
import type { Budget, Category, Currency, Settings, Snapshot, Transaction } from '@/domain/types';
import { DEFAULT_CURRENCIES, DEFAULT_SETTINGS, seedCategories } from './seed';

export interface SettingRow<K extends keyof Settings = keyof Settings> {
  key: K;
  value: Settings[K];
}

export type DbEvent = 'versionchange' | 'blocked';
const listeners = new Set<(e: DbEvent) => void>();
export function onDbEvent(listener: (e: DbEvent) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const emit = (e: DbEvent) => listeners.forEach((l) => l(e));
/** Tests only. */
export const emitDbEventForTest = emit;

export class PayToolsDB extends Dexie {
  transactions!: Table<Transaction, string>;
  categories!: Table<Category, string>;
  currencies!: Table<Currency, string>;
  budgets!: Table<Budget, string>;
  settings!: Table<SettingRow, string>;
  snapshots!: Table<Snapshot, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      transactions: 'id, date, [type+date], categoryId, updatedAt, deleted',
      categories: 'id, type, updatedAt',
      currencies: 'code',
      budgets: 'id, categoryId, updatedAt',
      settings: 'key',
      snapshots: 'id, createdAt',
    });

    // Runs only when the database is created for the first time.
    this.on('populate', async (tx) => {
      const now = new Date().toISOString();
      await tx.table('categories').bulkAdd(seedCategories(now));
      await tx.table('currencies').bulkAdd(DEFAULT_CURRENCIES);
      await tx.table('settings').bulkAdd(
        (Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]).map((key) => ({ key, value: DEFAULT_SETTINGS[key] })),
      );
    });

    // Another tab opened a newer version: step aside instead of blocking it.
    this.on('versionchange', () => {
      this.close();
      emit('versionchange');
      return false;
    });
    this.on('blocked', () => emit('blocked'));
  }
}

export function createDb(name = 'paytools'): PayToolsDB {
  return new PayToolsDB(name);
}

export const db = createDb();
