import { BASE_CURRENCY, backupFileSchema, type BackupFile } from '@/domain/schemas';
import { CURRENT_SCHEMA_VERSION, BACKUP_FORMAT, dataChecksum } from './serialize';

export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;

export type BackupRejection = 'too-large' | 'not-json' | 'wrong-format' | 'newer-version' | 'bad-checksum' | 'invalid-data' | 'missing-base-currency';

export interface BackupSummary {
  /** Live (not soft-deleted) transactions. */
  transactions: number;
  deletedTransactions: number;
  categories: number;
  currencies: number;
  budgets: number;
  /** Date range of live transactions, or null when there are none. */
  from: string | null;
  to: string | null;
}

export type ParsedBackup =
  | { ok: true; file: BackupFile; summary: BackupSummary }
  | { ok: false; reason: BackupRejection; message: string };

export const TOO_LARGE_MESSAGE = 'حجم فایل بیش از ۲۵ مگابایت است؛ این فایل پشتیبان برنامه نیست.';
const MESSAGES: Record<Exclude<BackupRejection, 'invalid-data'>, string> = {
  'too-large': TOO_LARGE_MESSAGE,
  'not-json': 'این فایل خالی، ناقص یا خراب است و خوانده نشد.',
  'wrong-format': 'این فایل پشتیبان پی‌تولز نیست.',
  'newer-version': 'این فایل با نسخه جدیدتر برنامه ساخته شده',
  'bad-checksum': 'فایل خراب یا دست‌کاری شده است (کد یکپارچگی نمی‌خواند).',
  'missing-base-currency': 'ارز پایه (ریال) در فایل نیست یا نادرست است.',
};

const fail = (reason: BackupRejection, message = MESSAGES[reason as Exclude<BackupRejection, 'invalid-data'>]): ParsedBackup => ({ ok: false, reason, message });

export function summarize(file: { data: BackupFile['data'] }): BackupSummary {
  const live = file.data.transactions.filter((t) => t.deleted === 0);
  const dates = live.map((t) => t.date).sort();
  return {
    transactions: live.length,
    deletedTransactions: file.data.transactions.length - live.length,
    categories: file.data.categories.length,
    currencies: file.data.currencies.length,
    budgets: file.data.budgets.filter((b) => b.deleted === 0).length,
    from: dates[0] ?? null,
    to: dates[dates.length - 1] ?? null,
  };
}

/** Validates a backup file's text without touching any database. Never throws. */
export async function parseBackup(text: string): Promise<ParsedBackup> {
  try {
    if (text.length > MAX_BACKUP_BYTES) return fail('too-large');
    let raw: unknown;
    try {
      raw = JSON.parse(text.replace(/^﻿/, ''));
    } catch {
      return fail('not-json');
    }
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return fail('wrong-format');
    const o = raw as Record<string, unknown>;
    if (o.format !== BACKUP_FORMAT) return fail('wrong-format');
    if (typeof o.schemaVersion === 'number' && o.schemaVersion > CURRENT_SCHEMA_VERSION) return fail('newer-version');
    if (o.data === null || typeof o.data !== 'object' || Array.isArray(o.data)) return fail('invalid-data', 'بخش داده‌های فایل ناقص است.');
    if (typeof o.checksum !== 'string' || o.checksum !== (await dataChecksum(o.data))) return fail('bad-checksum');

    const parsed = backupFileSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return fail('invalid-data', `داده‌های فایل معتبر نیست: ${issue?.message ?? ''}`.trim());
    }
    const irr = parsed.data.data.currencies.find((c) => c.code === BASE_CURRENCY);
    if (!irr || irr.decimals !== 0) return fail('missing-base-currency');
    return { ok: true, file: parsed.data, summary: summarize(parsed.data) };
  } catch {
    return fail('invalid-data', 'فایل پردازش نشد.');
  }
}
