/** Shared domain types. This layer imports nothing from React, Dexie or src/data. */

export type TxType = 'income' | 'expense';
export type Calendar = 'jalali' | 'gregorian';
export type DisplayUnit = 'toman' | 'rial';

/** Calendar date, Gregorian, no time/zone: 'YYYY-MM-DD'. */
export type ISODate = string;

/** Inclusive on both ends. */
export interface DateRange {
  start: ISODate;
  end: ISODate;
}

export interface SyncFields {
  id: string;
  createdAt: string;
  updatedAt: string;
  rev: number;
  deleted: 0 | 1;
}

export interface Transaction extends SyncFields {
  type: TxType;
  /** Integer, smallest unit of `currency` (rial, cent). */
  amount: number;
  currency: string;
  /** Rial per 1 major unit of `currency`; null for the base currency. */
  rate: number | null;
  /** Integer rial, frozen at entry time. */
  baseAmount: number;
  reason: string;
  categoryId: string;
  date: ISODate;
  note?: string;
}

export interface Category extends SyncFields {
  type: TxType;
  name: string;
  color: string;
  icon: string;
  order: number;
  archived: 0 | 1;
}

export interface Budget extends SyncFields {
  /** null = overall monthly cap. */
  categoryId: string | null;
  /** Integer rial. */
  limit: number;
}

export interface Currency {
  code: string;
  name: string;
  symbol: string;
  /** IRR: 0, USD: 2 */
  decimals: number;
  /** Last rate typed (rial per unit) — only to prefill the form. */
  lastRate: number | null;
}

export interface Settings {
  calendar: Calendar;
  displayUnit: DisplayUnit;
  theme: 'light' | 'dark' | 'system';
  /** Integer rial. */
  initialBalance: number;
  lastBackupAt: string | null;
}

export interface Snapshot {
  id: string;
  createdAt: string;
  reason: 'before-restore' | 'daily' | 'manual';
  payload: string;
}

export class MoneyOverflowError extends Error {
  constructor(message = 'مبلغ از حد مجاز بزرگ‌تر است') {
    super(message);
    this.name = 'MoneyOverflowError';
  }
}
