import { endOfMonth as gEndOfMonth } from 'date-fns';
import { endOfMonth as jEndOfMonth, format as jFormat, getMonth as jGetMonth, getYear as jGetYear, newDate as jNewDate } from 'date-fns-jalali';
import type { Calendar, DateRange, ISODate } from './types';

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const toFaDigits = (s: string): string => s.replace(/\d/g, (d) => FA_DIGITS[Number(d)]!);
const pad = (n: number, w = 2): string => String(n).padStart(w, '0');
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Date محلی (ساعت ۰) → 'YYYY-MM-DD' */
function toISO(d: Date): ISODate {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` as ISODate;
}

function parseISO(date: ISODate): Date {
  const m = ISO_RE.exec(date);
  if (!m) throw new RangeError(`تاریخ نامعتبر: ${date}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) {
    throw new RangeError(`تاریخ نامعتبر: ${date}`);
  }
  return dt;
}

function assertMonth(month: number): void {
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new RangeError(`ماه نامعتبر: ${month}`);
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISO(now);
}

export function dayRange(date: ISODate): DateRange {
  parseISO(date);
  return { start: date, end: date };
}

export function monthRange(cal: Calendar, year: number, month: number): DateRange {
  assertMonth(month);
  if (cal === 'jalali') {
    const start = jNewDate(year, month - 1, 1);
    return { start: toISO(start), end: toISO(jEndOfMonth(start)) };
  }
  const start = new Date(year, month - 1, 1);
  return { start: toISO(start), end: toISO(gEndOfMonth(start)) };
}

export function yearRange(cal: Calendar, year: number): DateRange {
  return { start: monthRange(cal, year, 1).start, end: monthRange(cal, year, 12).end };
}

export function monthsOfYear(cal: Calendar, year: number): DateRange[] {
  return Array.from({ length: 12 }, (_, i) => monthRange(cal, year, i + 1));
}

export function customRange(start: ISODate, end: ISODate): DateRange {
  parseISO(start);
  parseISO(end);
  if (start > end) throw new RangeError('تاریخ شروع بعد از تاریخ پایان است');
  return { start, end };
}

export function previousMonth(_cal: Calendar, year: number, month: number): { year: number; month: number } {
  assertMonth(month);
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

export function inRange(date: ISODate, r: DateRange): boolean {
  return date >= r.start && date <= r.end;
}

export function formatDate(date: ISODate, cal: Calendar): string {
  const d = parseISO(date);
  return toFaDigits(cal === 'jalali' ? jFormat(d, 'yyyy/MM/dd') : date.replaceAll('-', '/'));
}


const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const GREGORIAN_MONTHS = ['ژانویه', 'فوریه', 'مارس', 'آوریل', 'مه', 'ژوئن', 'ژوئیه', 'اوت', 'سپتامبر', 'اکتبر', 'نوامبر', 'دسامبر'];

/** سال و ماه (۱..۱۲) یک تاریخ در تقویم انتخابی. */
export function yearMonthOf(date: ISODate, cal: Calendar): { year: number; month: number } {
  const d = parseISO(date);
  return cal === 'jalali'
    ? { year: jGetYear(d), month: jGetMonth(d) + 1 }
    : { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export function monthName(cal: Calendar, month: number): string {
  assertMonth(month);
  return (cal === 'jalali' ? JALALI_MONTHS : GREGORIAN_MONTHS)[month - 1]!;
}

export function faDigits(n: number | string): string {
  return toFaDigits(String(n));
}
