/**
 * Restore, snapshots and "wipe everything".
 *
 * Snapshots live in the same browser as the data: they protect against a wrong restore or a slip of the
 * finger, NOT against clearing site data. Only an exported file is a real safety net.
 */
import type { BackupFile } from '@/domain/schemas';
import type { Settings, Snapshot } from '@/domain/types';
import { todayISO } from '@/domain/periods';
import type { PayToolsDB, SettingRow } from '../db';
import { DataError, toDataError, withDataErrors } from '../errors';
import { DEFAULT_CURRENCIES, DEFAULT_SETTINGS, seedCategories } from '../seed';
import { canonicalJson, readBackupData, serializeBackup, sha256Hex, type BackupData } from './serialize';
import { parseBackup } from './validate';
import { APP_VERSION } from '@/lib/app-version';

export const MAX_SNAPSHOTS = 10;

type Reason = Snapshot['reason'];
/** Lower number = dropped first when there are more than MAX_SNAPSHOTS. */
const KEEP_PRIORITY: Record<Reason, number> = { daily: 0, manual: 1, 'before-restore': 2 };

export type SnapshotInfo = Pick<Snapshot, 'id' | 'createdAt' | 'reason'> & { bytes: number };

async function pruneSnapshots(db: PayToolsDB, keepId: string): Promise<void> {
  const rows = await db.snapshots.toArray();
  const excess = rows.length - MAX_SNAPSHOTS;
  if (excess <= 0) return;
  const victims = rows
    .filter((r) => r.id !== keepId)
    .sort((x, y) => KEEP_PRIORITY[x.reason] - KEEP_PRIORITY[y.reason] || x.createdAt.localeCompare(y.createdAt))
    .slice(0, excess);
  await db.snapshots.bulkDelete(victims.map((v) => v.id));
}

export function createSnapshot(db: PayToolsDB, reason: Reason, now: Date): Promise<Snapshot> {
  return withDataErrors(async () => {
    const { text } = await serializeBackup(await readBackupData(db), { now, appVersion: APP_VERSION });
    const snap: Snapshot = { id: crypto.randomUUID(), createdAt: now.toISOString(), reason, payload: text };
    await db.snapshots.add(snap);
    await pruneSnapshots(db, snap.id);
    return snap;
  });
}

export function listSnapshots(db: PayToolsDB): Promise<SnapshotInfo[]> {
  return withDataErrors(async () => {
    const rows = await db.snapshots.orderBy('createdAt').reverse().toArray();
    return rows.map((r) => ({ id: r.id, createdAt: r.createdAt, reason: r.reason, bytes: r.payload.length }));
  });
}

export function getSnapshot(db: PayToolsDB, id: string): Promise<Snapshot | undefined> {
  return withDataErrors(() => db.snapshots.get(id));
}

export function deleteSnapshot(db: PayToolsDB, id: string): Promise<void> {
  return withDataErrors(() => db.snapshots.delete(id));
}

/** Checksum of what the user owns, ignoring the backup bookkeeping setting. */
export async function contentChecksum(data: BackupData): Promise<string> {
  const { lastBackupAt: _l, ...settings } = data.settings;
  return sha256Hex(canonicalJson({ ...data, settings }));
}

/**
 * One automatic snapshot per local day, and only when the data changed since the last snapshot of any kind.
 * Opening the app must never fail because of this, so it never throws.
 */
export async function ensureDailySnapshot(db: PayToolsDB, now: Date): Promise<boolean> {
  try {
    const today = todayISO(now);
    const latest = await db.snapshots.orderBy('createdAt').reverse().toArray();
    if (latest.some((s) => s.reason === 'daily' && todayISO(new Date(s.createdAt)) === today)) return false;
    const current = await contentChecksum(await readBackupData(db));
    const last = latest[0] ? await parseBackup(latest[0].payload) : null;
    if (last?.ok && (await contentChecksum(last.file.data)) === current) return false;
    await createSnapshot(db, 'daily', now);
    return true;
  } catch {
    return false;
  }
}

const REPLACED = ['transactions', 'categories', 'currencies', 'budgets', 'settings'] as const;
const tables = (db: PayToolsDB) => REPLACED.map((t) => db.table(t));

/** Replaces every table in ONE transaction: all or nothing. The theme row is this device's and stays. */
function replaceAll(db: PayToolsDB, data: BackupData, extraSettings: Partial<Settings>): Promise<void> {
  const rows: SettingRow[] = [];
  const merged: Partial<Settings> = { ...data.settings, ...extraSettings };
  for (const key of Object.keys(merged) as (keyof Settings)[]) {
    if (key !== 'theme' && merged[key] !== undefined) rows.push({ key, value: merged[key] } as SettingRow);
  }
  return db.transaction('rw', tables(db), async () => {
    await Promise.all(REPLACED.filter((t) => t !== 'settings').map((t) => db.table(t).clear()));
    await db.settings.where('key').notEqual('theme').delete();
    await db.transactions.bulkAdd(data.transactions as never);
    await db.categories.bulkAdd(data.categories as never);
    await db.currencies.bulkAdd(data.currencies as never);
    await db.budgets.bulkAdd(data.budgets as never);
    await db.settings.bulkAdd(rows);
  });
}

export interface RestoreOptions {
  now: Date;
  /** 'file': an external backup was just used, so its export time counts as the last backup. */
  source: 'file' | 'snapshot';
}

export async function restoreBackup(db: PayToolsDB, file: BackupFile, { now, source }: RestoreOptions): Promise<void> {
  try {
    // If the safety copy cannot be saved, nothing is replaced.
    const prev = (await readBackupData(db)).settings.lastBackupAt ?? null;
    await createSnapshot(db, 'before-restore', now);
    // exportedAt is not covered by the checksum: never let a file's claim put the last backup in the future.
    const exported = Date.parse(file.exportedAt) > now.getTime() ? now.toISOString() : file.exportedAt;
    await replaceAll(db, file.data, { lastBackupAt: source === 'file' ? exported : prev });
  } catch (err) {
    throw toDataError(err);
  }
}

export async function restoreSnapshot(db: PayToolsDB, id: string, opts: Pick<RestoreOptions, 'now'>): Promise<void> {
  const snap = await getSnapshot(db, id);
  if (!snap) throw new DataError('not-found');
  const parsed = await parseBackup(snap.payload);
  if (!parsed.ok) throw new DataError('validation', { message: parsed.message });
  await restoreBackup(db, parsed.file, { ...opts, source: 'snapshot' });
}

/** Back to the first-run state (default categories, currencies and settings). A snapshot is taken first. */
export async function wipeAllData(db: PayToolsDB, now: Date): Promise<void> {
  try {
    await createSnapshot(db, 'before-restore', now);
    const iso = now.toISOString();
    const data: BackupData = {
      transactions: [],
      categories: seedCategories(iso),
      currencies: DEFAULT_CURRENCIES,
      budgets: [],
      settings: (({ theme: _t, ...rest }) => rest)(DEFAULT_SETTINGS),
    };
    await replaceAll(db, data, {});
  } catch (err) {
    throw toDataError(err);
  }
}
