import { buildReportModel } from '@/domain/report-model';
import { monthRange, yearRange, dayRange, customRange } from '@/domain/periods';
import type { Category, Transaction } from '@/domain/types';
import { buildPdfView, chunkRows, cleanText, pdfFileName, type PdfRow } from './prepare';

const sync = { createdAt: '2026-11-29T10:00:00.000Z', updatedAt: '2026-11-29T10:00:00.000Z', rev: 1, deleted: 0 as const };
const t = (id: string, over: Partial<Transaction> = {}): Transaction => ({
  ...sync, id, type: 'expense', amount: 100, currency: 'IRR', rate: null, baseAmount: 100,
  reason: 'r', categoryId: 'food', date: '2026-12-02', ...over,
});
const cats: Category[] = [
  { ...sync, id: 'food', type: 'expense', name: 'خوراک', color: '#22c55e', icon: 'x', order: 1, archived: 0 },
  { ...sync, id: 'sal', type: 'income', name: 'حقوق', color: '#2563eb', icon: 'x', order: 1, archived: 0 },
];
const now = new Date(2026, 11, 5, 12);
const input = { categories: cats, calendar: 'jalali' as const, unit: 'toman' as const, now };
const month = (txs: Transaction[]) => buildReportModel({ ...input, kind: 'month', range: monthRange('jalali', 1405, 9), txs });

describe('cleanText', () => {
  it('removes bidi overrides, invisible and control characters but keeps the half-space', () => {
    expect(cleanText('a‮b⁦c‏\u0000d​')).toBe('abcd');
    expect(cleanText('می‌خواهم')).toBe('می‌خواهم');
  });
  it('normalises Arabic ي/ك, collapses whitespace and line breaks', () => {
    expect(cleanText('  خريد   ك\n\tتاب ')).toBe('خرید ک تاب');
  });
  it('caps absurd lengths and keeps markup as plain text', () => {
    expect(cleanText('x'.repeat(10_000)).length).toBeLessThanOrEqual(301);
    expect(cleanText('<script>alert(1)</script>')).toBe('<script>alert(1)</script>');
  });
});

describe('pdfFileName', () => {
  const m = (kind: 'day' | 'month' | 'year' | 'range' | 'all', range: ReturnType<typeof dayRange> | null) =>
    buildReportModel({ ...input, kind, range, txs: [] });
  it('names every report kind', () => {
    expect(pdfFileName(m('month', monthRange('jalali', 1405, 9)))).toBe('گزارش-ماهانه-۱۴۰۵-۰۹.pdf');
    expect(pdfFileName(m('year', yearRange('jalali', 1405)))).toBe('گزارش-سالانه-۱۴۰۵.pdf');
    expect(pdfFileName(m('day', dayRange('2026-11-29')))).toBe('گزارش-روزانه-۱۴۰۵-۰۹-۰۸.pdf');
    expect(pdfFileName(m('range', customRange('2026-11-01', '2026-11-29')))).toBe('گزارش-بازه-۱۴۰۵-۰۸-۱۰-تا-۱۴۰۵-۰۹-۰۸.pdf');
    expect(pdfFileName(m('all', null))).toBe('گزارش-کامل.pdf');
  });
  it('never contains path or reserved characters', () => {
    const model = { ...m('all', null), kind: 'range' as const, range: { start: '2026-11-01', end: '2026-11-29' } };
    // eslint-disable-next-line no-control-regex
    expect(pdfFileName(model)).not.toMatch(/[\\/:*?"<>|\u0000-\u001f]/);
  });
});

describe('buildPdfView', () => {
  const txs = [
    t('1', { type: 'income', categoryId: 'sal', baseAmount: 50_000_000, reason: 'حقوق', date: '2026-12-01' }),
    t('2', { baseAmount: 47_501, reason: 'خرید Apple (۲ عدد)', date: '2026-12-02' }),
    t('3', { baseAmount: 1_000_000, reason: 'اجارهٔ آینده', date: '2026-12-15' }),
    t('4', { deleted: 1, baseAmount: 999, date: '2026-12-02' }),
  ];
  const view = buildPdfView(month(txs), new Date(2026, 11, 5, 15, 30));

  it('header lines come from the model and the real click time', () => {
    expect(view.title).toBe('گزارش مالی ماهانه — آذر ۱۴۰۵');
    expect(view.periodLine).toBe('بازه: ۱۴۰۵/۰۹/۰۱ تا ۱۴۰۵/۰۹/۳۰');
    expect(view.generatedLine).toBe('تاریخ تهیه: ۱۴۰۵/۰۹/۱۴ · ساعت ۱۵:۳۰');
    expect(view.unitLine).toBe('مبالغ به تومان');
  });
  it('totals equal the model, odd rial included, and the future rows are announced', () => {
    expect(view.summary.map((s) => s.value)).toEqual(['۵٬۰۰۰٬۰۰۰', '۱۰۴٬۷۵۰٫۱', '+۴٬۸۹۵٬۲۴۹٫۹']);
    expect(view.futureNote).toBe('شامل ۱ تراکنش آینده');
  });
  it('lists only live rows in order with signed amounts and a future flag', () => {
    expect(view.rows.map((r) => r.reason)).toEqual(['حقوق', 'خرید Apple (۲ عدد)', 'اجارهٔ آینده']);
    expect(view.rows[1]).toMatchObject({ n: '۲', amount: '−۴٬۷۵۰٫۱', tone: 'expense', future: false, category: 'خوراک', typeLabel: 'هزینه' });
    expect(view.rows[2]!.future).toBe(true);
  });
  it('category rows carry shares that follow the model and bars relative to the largest', () => {
    expect(view.expense.rows.map((r) => [r.name, r.share, r.bar])).toEqual([['خوراک', '۱۰۰٪', 100]]);
    expect(view.income.rows[0]).toMatchObject({ name: 'حقوق', amount: '۵٬۰۰۰٬۰۰۰' });
  });
  it('sanitises user text', () => {
    const v = buildPdfView(month([t('1', { reason: 'a‮b' })]), now);
    expect(v.rows[0]!.reason).toBe('ab');
  });
  it('an empty period has an empty flag and no NaN anywhere', () => {
    const v = buildPdfView(month([]), now);
    expect(v.empty).toBe(true);
    expect(JSON.stringify(v)).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('yearly view: 12 months, unstarted months flagged, stats only from started ones', () => {
    const m = buildReportModel({ ...input, kind: 'year', range: yearRange('jalali', 1405), txs });
    const v = buildPdfView(m, now);
    expect(v.months).toHaveLength(12);
    expect(v.months![0]!.label).toBe('فروردین');
    expect(v.months![9]!.started).toBe(false); // Dey 1405 has not begun on 14 Azar
    expect(v.months![8]).toMatchObject({ label: 'آذر', income: '۵٬۰۰۰٬۰۰۰', started: true });
    expect(v.statLines.join(' ')).toContain('میانگین ماهانهٔ درآمد');
  });

  it('yearly view keeps the figures of a month that has not started but holds a future row', () => {
    const m = buildReportModel({ ...input, kind: 'year', range: yearRange('jalali', 1405), txs: [
      t('f1', { type: 'income', categoryId: 'sal', baseAmount: 70_000_000, date: '2027-01-02' }),
    ] });
    const dey = buildPdfView(m, now).months![9]!;
    expect(dey).toMatchObject({ label: 'دی', started: false, hasData: true, income: '۷٬۰۰۰٬۰۰۰' });
    expect(buildPdfView(m, now).months![10]!.hasData).toBe(false);
  });

  it('yearly view of a year that has not begun shows dashes, not zero averages over zero months', () => {
    const m = buildReportModel({ ...input, now: new Date(2026, 0, 10, 12), kind: 'year', range: yearRange('jalali', 1405), txs: [] });
    const v = buildPdfView(m, new Date(2026, 0, 10, 12));
    const lines = v.statLines.join(' | ');
    expect(lines).toContain('—');
    expect(lines).not.toContain('ماهِ آغازشده');
  });
});

describe('chunkRows', () => {
  const row = (reason: string, category = 'خوراک'): PdfRow => ({ n: '۱', date: 'd', typeLabel: 'هزینه', reason, category, amount: '۱', tone: 'expense', future: false });
  it('fills a page with single-line rows and starts the next one after it', () => {
    const pages = chunkRows(Array.from({ length: 100 }, () => row('نان')));
    expect(pages.length).toBeGreaterThan(2);
    expect(pages.flat()).toHaveLength(100);
    expect(pages[1]!.length).toBeGreaterThanOrEqual(25);
  });
  it('puts fewer rows on a page when reasons wrap', () => {
    const short = chunkRows(Array.from({ length: 60 }, () => row('نان')))[1]!.length;
    const wrapped = chunkRows(Array.from({ length: 60 }, () => row('یک توضیح بسیار طولانی '.repeat(8))))[1]!.length;
    expect(wrapped).toBeLessThan(short / 2);
  });
  it('a single row is never split away and the first page leaves room for the section title', () => {
    expect(chunkRows([row('x')])).toHaveLength(1);
    expect(chunkRows([])).toEqual([]);
    const [first, second] = chunkRows(Array.from({ length: 100 }, () => row('نان')));
    expect(first!.length).toBeLessThan(second!.length);
  });
});
