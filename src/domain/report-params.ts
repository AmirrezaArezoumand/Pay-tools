import { customRange, dayRange, monthRange, yearMonthOf, yearRange } from './periods';
import type { Calendar, DateRange, ISODate } from './types';

export type ReportParamKind = 'month' | 'year' | 'range';

/** A valid real date or null. Never throws, never echoes the input. */
function asDate(v: string | null): ISODate | null {
  if (v === null || v.length !== 10) return null;
  try { return dayRange(v).start; } catch { return null; }
}

function periodContaining(kind: 'month' | 'year', date: ISODate, cal: Calendar): DateRange {
  const { year, month } = yearMonthOf(date, cal);
  return kind === 'month' ? monthRange(cal, year, month) : yearRange(cal, year);
}

/**
 * The report period encoded in the URL. Dates in the URL are always Gregorian ISO, so a link survives a calendar switch.
 * Missing params mean "the current period" (not an error); present-but-bad params fall back to it and say so.
 */
export function parseReportParams(kind: ReportParamKind, params: URLSearchParams, today: ISODate, cal: Calendar): { range: DateRange; fellBack: boolean } {
  const current = kind === 'range' ? periodContaining('month', today, cal) : periodContaining(kind, today, cal);
  if (kind === 'range') {
    const [rawFrom, rawTo] = [params.get('from'), params.get('to')];
    if (rawFrom === null && rawTo === null) return { range: current, fellBack: false };
    const [from, to] = [asDate(rawFrom), asDate(rawTo)];
    if (from && to && from <= to) return { range: customRange(from, to), fellBack: false };
    return { range: current, fellBack: true };
  }
  const raw = params.get('d');
  if (raw === null) return { range: current, fellBack: false };
  const d = asDate(raw);
  return d ? { range: periodContaining(kind, d, cal), fellBack: false } : { range: current, fellBack: true };
}

const PATH = { month: '/reports/monthly', year: '/reports/yearly', range: '/reports/range' } as const;

export function reportHref(kind: 'month' | 'year', date: ISODate): string;
export function reportHref(kind: 'range', range: DateRange): string;
export function reportHref(kind: ReportParamKind, value: ISODate | DateRange): string {
  if (kind === 'range') { const r = value as DateRange; return `${PATH.range}?from=${r.start}&to=${r.end}`; }
  return `${PATH[kind]}?d=${value as ISODate}`;
}

/** Number of calendar days in the range, both ends included (UTC arithmetic, DST-safe). */
export function rangeDays(range: DateRange): number {
  const ms = (d: ISODate) => { const [y, m, day] = d.split('-').map(Number) as [number, number, number]; return Date.UTC(y, m - 1, day); };
  return Math.round((ms(range.end) - ms(range.start)) / 86_400_000) + 1;
}

/** Longest range that still gets a daily chart; longer ones are better read in the yearly report. */
export const DAILY_CHART_MAX_DAYS = 62;
