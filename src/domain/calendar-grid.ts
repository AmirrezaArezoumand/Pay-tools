import { monthRange, yearMonthOf } from './periods';
import type { Calendar, ISODate } from './types';

const DAY_MS = 86_400_000;
const utc = (d: ISODate): number => {
  const [y, m, dd] = d.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, dd);
};
const fromUtc = (ms: number): ISODate => new Date(ms).toISOString().slice(0, 10);

/** UTC arithmetic: immune to time zones and DST. */
export function addDays(date: ISODate, n: number): ISODate {
  return fromUtc(utc(date) + n * DAY_MS);
}

/** Day of month (1-based) of `date` in the chosen calendar. */
export function dayOfMonth(date: ISODate, cal: Calendar): number {
  const { year, month } = yearMonthOf(date, cal);
  return (utc(date) - utc(monthRange(cal, year, month).start)) / DAY_MS + 1;
}

/** Weeks of a month; Saturday-first for Jalali, Sunday-first for Gregorian. null pads the edges. */
export function monthGrid(cal: Calendar, year: number, month: number): (ISODate | null)[][] {
  const { start, end } = monthRange(cal, year, month);
  const sunday0 = new Date(utc(start)).getUTCDay(); // 0 = Sunday
  const lead = cal === 'jalali' ? (sunday0 + 1) % 7 : sunday0;
  const count = (utc(end) - utc(start)) / DAY_MS + 1;
  const cells: (ISODate | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => addDays(start, i))];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

const DIGITS: Record<string, string> = {};
[...'۰۱۲۳۴۵۶۷۸۹'].forEach((d, i) => { DIGITS[d] = String(i); });
[...'٠١٢٣٤٥٦٧٨٩'].forEach((d, i) => { DIGITS[d] = String(i); });
const INVISIBLE = /[​-‏؜‪-‮⁦-⁩﻿]/g;

/** Parses typed dates like ۱۴۰۵/۰۹/۰۸, 1405-9-8, ١٤٠٥.٩.٨ in the given calendar → Gregorian ISO, or null. */
export function parseDateInput(text: string, cal: Calendar): ISODate | null {
  const norm = text.replace(INVISIBLE, '').replace(/[۰-۹٠-٩]/g, (d) => DIGITS[d] ?? d).trim();
  const m = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/.exec(norm);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const [lo, hi] = cal === 'jalali' ? [1300, 1700] : [1900, 2200];
  if (year < lo || year > hi || month < 1 || month > 12 || day < 1) return null;
  const { start, end } = monthRange(cal, year, month);
  const len = (utc(end) - utc(start)) / DAY_MS + 1;
  return day > len ? null : addDays(start, day - 1);
}
