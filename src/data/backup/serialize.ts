import { format as jFormat } from 'date-fns-jalali';
import type { BackupFile } from '@/domain/schemas';
import type { Calendar } from '@/domain/types';
import type { PayToolsDB } from '../db';
import { getSettings } from '../repos/settings.repo';

export const BACKUP_FORMAT = 'paytools-backup' as const;
/** The newest file schema this build understands. */
export const CURRENT_SCHEMA_VERSION = 1;

export type BackupData = BackupFile['data'];

/** JSON with every object's keys sorted, so the checksum never depends on key order or whitespace. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const dataChecksum = (data: unknown): Promise<string> => sha256Hex(canonicalJson(data));

/** Everything the user owns, including soft-deleted rows. The theme is a per-device UI choice and stays out. */
export async function readBackupData(db: PayToolsDB): Promise<BackupData> {
  // One read transaction: the five tables come from the same moment even if another tab writes meanwhile.
  const [transactions, categories, currencies, budgets, settings] = await db.transaction(
    'r',
    [db.transactions, db.categories, db.currencies, db.budgets, db.settings],
    () => Promise.all([db.transactions.toArray(), db.categories.toArray(), db.currencies.toArray(), db.budgets.toArray(), getSettings(db)]),
  );
  const { theme: _theme, ...rest } = settings;
  return { transactions, categories, currencies, budgets, settings: rest };
}

export async function serializeBackup(
  data: BackupData,
  { now, appVersion }: { now: Date; appVersion: string },
): Promise<{ file: BackupFile; text: string }> {
  // Not validated on the way out: the user must always be able to save what they have (and a safety snapshot
  // must never block a restore). Strict validation is for files coming IN.
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    appVersion,
    exportedAt: now.toISOString(),
    checksum: await dataChecksum(data),
    data,
  };
  return { file, text: JSON.stringify(file, null, 2) };
}

export function backupFileName(now: Date, calendar: Calendar): string {
  const day = calendar === 'jalali' ? jFormat(now, 'yyyy-MM-dd') : now.toLocaleDateString('sv-SE');
  return `paytools-backup-${day}.json`;
}
