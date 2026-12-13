// @vitest-environment node
import { resolve } from 'node:path';
import { buildReportModel } from '@/domain/report-model';
import { customRange, monthRange, yearRange } from '@/domain/periods';
import type { Category, Transaction } from '@/domain/types';
import { renderReportPdf } from './index';
import { pdfItems, pdfPages } from './pdf-text';

const sync = { createdAt: '2026-11-29T10:00:00.000Z', updatedAt: '2026-11-29T10:00:00.000Z', rev: 1, deleted: 0 as const };
const t = (id: string, over: Partial<Transaction> = {}): Transaction => ({
  ...sync, id, type: 'expense', amount: 100, currency: 'IRR', rate: null, baseAmount: 100,
  reason: 'r', categoryId: 'food', date: '2026-12-02', ...over,
});
const cats: Category[] = [
  { ...sync, id: 'food', type: 'expense', name: 'خوراک', color: '#22c55e', icon: 'x', order: 1, archived: 0 },
  { ...sync, id: 'sal', type: 'income', name: 'حقوق', color: '#2563eb', icon: 'x', order: 1, archived: 0 },
];
const base = { categories: cats, calendar: 'jalali' as const, unit: 'toman' as const, now: new Date(2026, 11, 5, 12) };
const FONTS = resolve('public/fonts/pdf');
const render = async (model: ReturnType<typeof buildReportModel>) => {
  const { blob } = await renderReportPdf(model, new Date(2026, 11, 5, 15, 30), FONTS);
  return pdfPages(new Uint8Array(await blob.arrayBuffer()));
};
const items = async (model: ReturnType<typeof buildReportModel>) => {
  const { blob } = await renderReportPdf(model, new Date(2026, 11, 5, 15, 30), FONTS);
  return pdfItems(new Uint8Array(await blob.arrayBuffer()));
};
const month = (txs: Transaction[]) => buildReportModel({ ...base, kind: 'month', range: monthRange('jalali', 1405, 9), txs });
const fa = (n: number) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!);
const text = (pages: string[]) => pages.join(' ').replace(/\s+/g, ' ');

describe('ReportDocument', () => {
  it('prints title, totals, categories, every reason and the page footer', async () => {
    const pages = await render(month([
      t('1', { type: 'income', categoryId: 'sal', baseAmount: 50_000_000, reason: 'حقوق ماهانه', date: '2026-12-01' }),
      t('2', { baseAmount: 47_501, reason: 'خرید نان', date: '2026-12-02' }),
    ]));
    const all = text(pages);
    for (const s of ['گزارش مالی ماهانه', '۵٬۰۰۰٬۰۰۰', '۴٬۷۵۰٫۱', 'خوراک', 'حقوق ماهانه', 'خرید نان', '۱۴۰۵/۰۹/۰۱', 'مبالغ به تومان']) expect(all, s).toContain(s);
    expect(pages).toHaveLength(1);
    expect(all).toMatch(/صفحه ۱ از ۱/);
  }, 30_000);

  it('an empty period gets the empty message and no NaN', async () => {
    const all = text(await render(month([])));
    expect(all).toContain('در این بازه تراکنشی ثبت نشده است');
    expect(all).not.toMatch(/NaN|undefined|Infinity/);
  }, 30_000);

  it('a 200-character word without spaces does not blow up the layout', async () => {
    const pages = await render(month([t('1', { reason: 'ا'.repeat(200) })]));
    expect(pages.length).toBeLessThanOrEqual(2);
    expect(text(pages)).toContain('ا'.repeat(20));
  }, 30_000);

  it('many rows paginate with the table header repeated and a correct total page count', async () => {
    const txs = Array.from({ length: 120 }, (_, i) => t(`${i}`, { reason: `ردیف ${fa(i + 1)}`, baseAmount: 10 * (i + 1) }));
    const pages = await render(month(txs));
    expect(pages.length).toBeGreaterThan(2);
    const n = pages.length;
    pages.forEach((p, i) => expect(p.replace(/\s+/g, ' ')).toMatch(new RegExp(`صفحه ${fa(i + 1)} از ${fa(n)}`)));
    for (const p of pages.slice(1)) expect(p).toContain('دلیل'); // header repeats
    expect(text(pages)).toContain('ردیف ۱۲۰');
  }, 60_000);

  it('yearly: twelve month rows, an unstarted month is marked, averages match the model', async () => {
    const model = buildReportModel({ ...base, kind: 'year', range: yearRange('jalali', 1405), txs: [
      t('1', { type: 'income', categoryId: 'sal', baseAmount: 90_000_000, date: '2026-12-01' }),
    ] });
    const all = text(await render(model));
    for (const m of ['فروردین', 'اسفند', 'آذر']) expect(all).toContain(m);
    expect(all).toContain('هنوز شروع نشده');
    expect(all).toMatch(/میانگین.*درآمد: ۱٬۰۰۰٬۰۰۰/); // 9,000,000 toman over 9 started months
  }, 30_000);

  it('day, range and all-transactions reports render', async () => {
    const txs = [t('1', { reason: 'یک روز', date: '2026-11-29' })];
    for (const [kind, range] of [['day', customRange('2026-11-29', '2026-11-29')], ['range', customRange('2026-11-01', '2026-11-29')], ['all', null]] as const) {
      const all = text(await render(buildReportModel({ ...base, kind, range, txs })));
      expect(all, kind).toContain('یک روز');
    }
  }, 60_000);

  it('hostile text is printed as plain text', async () => {
    const all = text(await render(month([t('1', { reason: '<script>alert(1)</script> ‮evil' })])));
    // right-to-left bidi puts the leading «<» of a Latin run after it visually, so assert the body of the markup, not its first character
    expect(all).toContain('script>alert(1)</script>');
    expect(all).toContain('evil');
  }, 30_000);

  it('a long yearly report never leaves the transactions header orphaned at the bottom of a page', async () => {
    const txs = [
      t('i1', { type: 'income', categoryId: 'sal', baseAmount: 90_000_000, date: '2026-12-01' }),
      ...Array.from({ length: 70 }, (_, k) => t(`e${k}`, { reason: `خرید ${fa(k + 1)}`, baseAmount: 1000 * (k + 1) })),
    ];
    const pages = await render(buildReportModel({ ...base, kind: 'year', range: yearRange('jalali', 1405), txs }));
    const header = /# تاریخ نوع دلیل دسته مبلغ/;
    pages.forEach((p, k) => {
      const flat = p.replace(/\s+/g, ' ');
      if (header.test(flat)) expect(flat, `page ${k + 1}`).toMatch(/# تاریخ نوع دلیل دسته مبلغ [۰-۹]+ /); // a data row follows the header
    });
    expect(pages[0]!.replace(/\s+/g, ' ')).not.toMatch(header);
  }, 60_000);

  it('every text in the document is laid out right-to-left (react-pdf defaults to ltr, which reverses the word order of mixed Persian/Latin text)', async () => {
    const { Text } = await import('@react-pdf/renderer');
    const { buildPdfView } = await import('./prepare');
    const { ReportDocument } = await import('./ReportDocument');
    const view = buildPdfView(buildReportModel({ ...base, kind: 'year', range: yearRange('jalali', 1405), txs: Array.from({ length: 50 }, (_, k) => t(`d${k}`, { reason: 'خرید Apple Store (۲ عدد)', date: '2026-12-02' })) }), new Date(2026, 11, 5, 15, 30));
    const texts: { style: unknown }[] = [];
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!node || typeof node !== 'object' || !('type' in node)) return;
      const el = node as { type: unknown; props: { children?: unknown; style?: unknown } };
      if (el.type === Text) texts.push({ style: el.props.style });
      if (typeof el.type === 'function') return walk((el.type as (p: unknown) => unknown)(el.props));
      walk(el.props?.children);
    };
    walk(ReportDocument({ view }));
    expect(texts.length).toBeGreaterThan(20);
    const flat = (st: unknown): Record<string, unknown> => (Array.isArray(st) ? Object.assign({}, ...st.map(flat)) : ((st as Record<string, unknown>) ?? {}));
    const offenders = texts.filter((x) => flat(x.style).direction !== 'rtl');
    expect(offenders).toHaveLength(0);
  }, 30_000);

  it('a very long word is broken so no text run is wider than its column', async () => {
    for (const word of ['ا'.repeat(200), 'a'.repeat(300)]) {
      const all = await items(month([t('1', { reason: word, categoryId: 'food' })]));
      const widest = Math.max(...all.filter((i) => /^[اa]+$/.test(i.str.trim())).map((i) => i.w));
      expect(widest, word.slice(0, 3)).toBeLessThan(200); // the reason column is ~190 pt wide
    }
  }, 60_000);

  it('rows that wrap onto several lines never push rows onto a page without the table header', async () => {
    const long = 'توضیح بلند برای یک خرید که چند خط می‌شود '.repeat(3);
    const txs = Array.from({ length: 46 }, (_, k) => t(`w${k}`, { reason: `${long}${fa(k + 1)}`, baseAmount: 100 + k }));
    const pages = await render(month(txs));
    const tableStart = pages.findIndex((p) => /# تاریخ نوع دلیل دسته مبلغ/.test(p.replace(/\s+/g, ' ')));
    expect(tableStart).toBeGreaterThanOrEqual(0);
    pages.slice(tableStart).forEach((p, k) => expect(p.replace(/\s+/g, ' '), `table page ${k + 1}`).toMatch(/# تاریخ نوع دلیل دسته مبلغ/));
  }, 60_000);

  it('yearly: a month that has not started but holds a future-dated row still shows its amount', async () => {
    const model = buildReportModel({ ...base, kind: 'year', range: yearRange('jalali', 1405), txs: [
      t('f1', { type: 'income', categoryId: 'sal', baseAmount: 70_000_000, date: '2027-01-02' }), // 12 Dey 1405
    ] });
    const all = text(await render(model));
    // Dey holds the row, so only Bahman and Esfand are «not started» (not three months)
    expect(all.split('هنوز شروع نشده').length - 1).toBe(2);
  }, 30_000);
});
