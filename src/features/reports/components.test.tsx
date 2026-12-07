import { fireEvent, render, screen, within } from '@testing-library/react';
import { buildReportModel } from '@/domain/report-model';
import { monthRange } from '@/domain/periods';
import type { Category, Transaction } from '@/domain/types';
import { CategoryBreakdown } from './CategoryBreakdown';
import { ReportSummary } from './ReportSummary';
import { ReportTransactions } from './ReportTransactions';

const sync = { createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', rev: 1, deleted: 0 as const };
const cat = (id: string, type: 'income' | 'expense', name: string, archived: 0 | 1 = 0): Category =>
  ({ ...sync, id, type, name, color: '#22c55e', icon: 'x', order: 1, archived });
const tx = (id: string, over: Partial<Transaction> = {}): Transaction => ({
  ...sync, id, type: 'expense', amount: 100, currency: 'IRR', rate: null, baseAmount: 100, reason: `ردیف ${id}`, categoryId: 'food', date: '2026-12-02', ...over,
});
const cats = [cat('food', 'expense', 'خوراک', 1), cat('sal', 'income', 'حقوق')];
const range = monthRange('jalali', 1405, 9);
const now = new Date(2026, 11, 5, 12, 0);
const model = (txs: Transaction[]) => buildReportModel({ kind: 'month', range, txs, categories: cats, calendar: 'jalali', unit: 'toman', now });

describe('ReportSummary', () => {
  it('shows the exact totals (odd rial included), counts and the future-row note', () => {
    const m = model([
      tx('a', { type: 'income', categoryId: 'sal', baseAmount: 47_501 }),
      tx('b', { baseAmount: 20_000 }),
      tx('c', { baseAmount: 10, date: '2026-12-20' }), // after today (5 Dec)
    ]);
    render(<ReportSummary model={m} />);
    expect(screen.getByRole('group', { name: 'درآمد' })).toHaveTextContent('۴٬۷۵۰٫۱');
    expect(screen.getByRole('group', { name: 'هزینه' })).toHaveTextContent('۲٬۰۰۱');
    expect(screen.getByRole('group', { name: 'خالص' })).toHaveTextContent('۲٬۷۴۹٫۱');
    expect(screen.getByText('شامل ۱ تراکنش آینده')).toBeInTheDocument();
    expect(screen.getByText('مبالغ به تومان')).toBeInTheDocument();
  });
  it('no future rows → no note', () => {
    render(<ReportSummary model={model([tx('a')])} />);
    expect(screen.queryByText(/تراکنش آینده/)).not.toBeInTheDocument();
  });
});

describe('CategoryBreakdown', () => {
  it('lists every category with amount and share; archived and unknown categories keep a name', () => {
    const m = model([tx('a', { baseAmount: 600 }), tx('b', { categoryId: 'ghost', baseAmount: 400 })]);
    render(<CategoryBreakdown model={m} onSelect={() => undefined} />);
    const list = screen.getByRole('list', { name: 'سهم دسته‌ها از هزینه' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('خوراک');
    expect(items[0]).toHaveTextContent('۶۰٪');
    expect(items[1]).toHaveTextContent('بدون دسته');
  });
  it('clicking a category reports which one, with its type', () => {
    const onSelect = vi.fn();
    render(<CategoryBreakdown model={model([tx('a'), tx('s', { type: 'income', categoryId: 'sal' })])} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'نمایش تراکنش‌های خوراک' }));
    expect(onSelect).toHaveBeenCalledWith({ categoryId: 'food', type: 'expense' });
    fireEvent.click(screen.getByRole('button', { name: 'نمایش تراکنش‌های حقوق' }));
    expect(onSelect).toHaveBeenLastCalledWith({ categoryId: 'sal', type: 'income' });
  });
  it('an empty side says so and has no NaN', () => {
    const { container } = render(<CategoryBreakdown model={model([])} onSelect={() => undefined} />);
    expect(screen.getByText('درآمدی در این بازه ثبت نشده')).toBeInTheDocument();
    expect(screen.getByText('هزینه‌ای در این بازه ثبت نشده')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/NaN/);
  });
});

describe('ReportTransactions', () => {
  const many = Array.from({ length: 120 }, (_, i) => tx(String(i + 1).padStart(3, '0'), { date: `2026-11-${String((i % 8) + 23).padStart(2, '0')}`, baseAmount: i + 1 }));
  const props = { categories: cats, unit: 'toman' as const, calendar: 'jalali' as const, today: '2026-12-05' };

  it('shows 50 per page and can move on; signs distinguish income from expense', () => {
    render(<ReportTransactions transactions={[tx('i', { type: 'income', categoryId: 'sal', baseAmount: 900 }), ...many]} {...props} />);
    const list = screen.getByRole('list', { name: 'فهرست تراکنش‌های گزارش' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(50);
    expect(screen.getByText('صفحه ۱ از ۳')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'صفحه بعد' }));
    expect(screen.getByText('صفحه ۲ از ۳')).toBeInTheDocument();
  });
  it('marks future rows and shows signed amounts', () => {
    render(<ReportTransactions transactions={[tx('i', { type: 'income', categoryId: 'sal', baseAmount: 900 }), tx('f', { baseAmount: 300, date: '2026-12-20' })]} {...props} />);
    expect(screen.getByText('ردیف f').closest('li')).toHaveTextContent('آینده');
    expect(screen.getByText('ردیف f').closest('li')).toHaveTextContent('−۳۰');
    expect(screen.getByText('ردیف i').closest('li')).toHaveTextContent('+۹۰');
  });
  it('no rows → the empty message', () => {
    render(<ReportTransactions transactions={[]} {...props} />);
    expect(screen.getByText('در این بازه تراکنشی ثبت نشده است')).toBeInTheDocument();
  });
  it('5000 rows render only one page worth of DOM', () => {
    const big = Array.from({ length: 5000 }, (_, i) => tx(`b${i}`));
    const { container } = render(<ReportTransactions transactions={big} {...props} />);
    expect(container.querySelectorAll('li')).toHaveLength(50);
  });
});
