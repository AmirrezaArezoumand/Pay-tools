import { formatMoney } from '@/domain/money';
import { faDigits, formatDate, monthName, todayISO, yearMonthOf } from '@/domain/periods';
import type { ReportModel } from '@/domain/report-model';
import { formatShare } from '@/lib/format-share';

/**
 * Everything the PDF prints, already as final strings. Pure and free of react-pdf, so it is unit-tested directly;
 * no figure is computed here, all of them come from the ReportModel.
 */
export interface PdfCategoryRow { name: string; color: string; amount: string; share: string; count: string; bar: number }
export interface PdfRow { n: string; date: string; typeLabel: string; reason: string; category: string; amount: string; tone: 'income' | 'expense'; future: boolean }
export interface PdfMonth { label: string; income: string; expense: string; net: string; started: boolean; hasData: boolean; incomeBar: number; expenseBar: number }
export interface PdfView {
  fileName: string;
  title: string;
  periodLine: string;
  generatedLine: string;
  unitLine: string;
  futureNote: string | null;
  summary: { label: string; value: string; count: string; tone: 'income' | 'expense' | 'net' }[];
  income: { rows: PdfCategoryRow[] };
  expense: { rows: PdfCategoryRow[] };
  months: PdfMonth[] | null;
  statLines: string[];
  rows: PdfRow[];
  empty: boolean;
}

const MAX_TEXT = 300;
// Bidi embeddings/overrides/isolates and marks (can reorder what the reader sees), zero-width space/BOM; the half-space U+200C is kept.
const INVISIBLE = /[؜​‎‏‪-‮⁠⁦-⁩﻿]/g;
const LINE_BREAKS = /[\t\n\v\f\r\u0085\u2028\u2029]+/g; // become a space
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/g; // any other control character is dropped

/** User text → safe plain text for the PDF: no control or direction-forging characters, Persian ی/ک, one line, bounded. */
export function cleanText(s: string): string {
  const t = s.replace(INVISIBLE, '').replace(LINE_BREAKS, ' ').replace(CONTROL, '').replaceAll('ي', 'ی').replaceAll('ك', 'ک').replace(/\s+/g, ' ').trim();
  return t.length > MAX_TEXT ? `${t.slice(0, MAX_TEXT)}…` : t;
}

const KIND_NAME = { day: 'روزانه', month: 'ماهانه', year: 'سالانه', range: 'بازه', all: 'کامل' } as const;
// eslint-disable-next-line no-control-regex
const RESERVED = /[\\/:*?"<>|\u0000-\u001F\u007F‎‏‪-‮⁦-⁩]/g;

export function pdfFileName(model: ReportModel): string {
  const { kind, range, calendar } = model;
  const dashed = (d: string) => formatDate(d, calendar).replaceAll('/', '-');
  const parts = ['گزارش', KIND_NAME[kind]];
  if (range) {
    const { year, month } = yearMonthOf(range.start, calendar);
    if (kind === 'month') parts.push(`${faDigits(year)}-${faDigits(String(month).padStart(2, '0'))}`);
    else if (kind === 'year') parts.push(faDigits(year));
    else if (kind === 'day') parts.push(dashed(range.start));
    else parts.push(dashed(range.start), 'تا', dashed(range.end));
  }
  const name = parts.join('-').replace(RESERVED, '').replace(/\s+/g, '-').slice(0, 120);
  return `${name}.pdf`;
}

const tone = (type: 'income' | 'expense'): 'income' | 'expense' => type;

export function buildPdfView(model: ReportModel, generatedAt: Date): PdfView {
  const { unit, calendar, summary, range } = model;
  const today = todayISO(generatedAt);
  const money = (rial: number, sign = false) => formatMoney(rial, unit, { sign });
  const hh = faDigits(String(generatedAt.getHours()).padStart(2, '0'));
  const mm = faDigits(String(generatedAt.getMinutes()).padStart(2, '0'));

  const catRows = (rows: ReportModel['incomeByCategory']): PdfCategoryRow[] => {
    const top = rows.reduce((m, r) => Math.max(m, r.total), 0);
    return rows.map((r) => ({
      name: cleanText(r.name), color: r.color, amount: money(r.total), share: formatShare(r.shareBp),
      count: faDigits(r.count), bar: top > 0 ? Math.round((r.total / top) * 100) : 0,
    }));
  };

  let months: PdfMonth[] | null = null;
  const statLines: string[] = [];
  if (model.monthly) {
    const maxOf = (key: 'income' | 'expense') => model.monthly!.reduce((m, r) => Math.max(m, r[key]), 0);
    const [mi, me] = [maxOf('income'), maxOf('expense')];
    months = model.monthly.map((r) => ({
      label: monthName(calendar, yearMonthOf(r.range.start, calendar).month),
      income: money(r.income), expense: money(r.expense), net: money(r.net, true),
      started: r.range.start <= today,
      hasData: r.incomeCount + r.expenseCount > 0,
      incomeBar: mi > 0 ? Math.round((r.income / mi) * 100) : 0,
      expenseBar: me > 0 ? Math.round((r.expense / me) * 100) : 0,
    }));
    const elapsed = months.filter((m) => m.started).length;
    const st = model.stats;
    if (st) {
      const at = (i: number | null, key: 'income' | 'expense') =>
        i === null ? 'ندارد' : `${months![i]!.label} (${money(model.monthly![i]![key])})`;
      statLines.push(
        `بیشترین درآمد: ${at(st.maxIncomeIndex, 'income')}`,
        `بیشترین هزینه: ${at(st.maxExpenseIndex, 'expense')}`,
        `میانگین ماهانهٔ درآمد: ${elapsed > 0 ? money(st.avgIncome) : '—'}`,
        `میانگین ماهانهٔ هزینه: ${elapsed > 0 ? money(st.avgExpense) : '—'}`,
      );
      if (elapsed > 0) statLines.push(`میانگین‌ها بر پایهٔ ${faDigits(elapsed)} ماهِ آغازشده (شامل ماه جاری)`);
    }
  }

  const names = new Map<string, string>();
  for (const r of [...model.incomeByCategory, ...model.expenseByCategory]) names.set(r.categoryId, r.name);

  const rows: PdfRow[] = model.transactions.map((t, i) => ({
    n: faDigits(i + 1),
    date: formatDate(t.date, calendar),
    typeLabel: t.type === 'income' ? 'درآمد' : 'هزینه',
    reason: cleanText(t.reason),
    category: cleanText(names.get(t.categoryId) ?? 'بدون دسته'),
    amount: money(t.type === 'income' ? t.baseAmount : -t.baseAmount, true).replace(/^\+/, ''),
    tone: tone(t.type),
    future: t.date > today,
  }));

  return {
    fileName: pdfFileName(model),
    title: model.title,
    periodLine: !range ? 'بازه: همهٔ تراکنش‌ها'
      : model.kind === 'day' ? `روز: ${formatDate(range.start, calendar)}`
      : `بازه: ${formatDate(range.start, calendar)} تا ${formatDate(range.end, calendar)}`,
    generatedLine: `تاریخ تهیه: ${formatDate(today, calendar)} · ساعت ${hh}:${mm}`,
    unitLine: unit === 'toman' ? 'مبالغ به تومان' : 'مبالغ به ریال',
    futureNote: model.futureCount > 0 ? `شامل ${faDigits(model.futureCount)} تراکنش آینده` : null,
    summary: [
      { label: 'درآمد', value: money(summary.income), count: faDigits(summary.incomeCount), tone: 'income' },
      { label: 'هزینه', value: money(summary.expense), count: faDigits(summary.expenseCount), tone: 'expense' },
      { label: 'خالص', value: money(summary.net, true), count: '', tone: 'net' },
    ],
    income: { rows: catRows(model.incomeByCategory) },
    expense: { rows: catRows(model.expenseByCategory) },
    months,
    statLines,
    rows,
    empty: model.transactions.length === 0,
  };
}

// --- pagination of the transactions table -------------------------------------------------
// Estimated heights in points. Rows wrap when the reason/category is long, so a fixed rows-per-page count would overflow a page
// (and the overflow would land on a page without the table header). Deliberately a little pessimistic.
const PAGE_BUDGET = 680;
const FIRST_PAGE_TITLE = 30;
const HEAD_ROW = 22;
const REASON_CHARS = 40;
const CATEGORY_CHARS = 17;

/** Estimated height of one table row. */
export function rowHeight(r: PdfRow): number {
  const lines = Math.max(1, Math.ceil((r.reason.length + (r.future ? 8 : 0)) / REASON_CHARS), Math.ceil(r.category.length / CATEGORY_CHARS));
  return 7 + 15 * lines;
}

/** Cuts the rows into table pages by estimated height; every page has room for the repeated header, the first one also for the section title. */
export function chunkRows(rows: PdfRow[]): PdfRow[][] {
  const pages: PdfRow[][] = [];
  let cur: PdfRow[] = [];
  let used = HEAD_ROW + FIRST_PAGE_TITLE;
  for (const r of rows) {
    const h = rowHeight(r);
    if (cur.length > 0 && used + h > PAGE_BUDGET) {
      pages.push(cur);
      cur = [];
      used = HEAD_ROW;
    }
    cur.push(r);
    used += h;
  }
  if (cur.length > 0) pages.push(cur);
  return pages;
}
