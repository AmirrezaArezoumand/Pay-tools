import { render, screen, within } from '@testing-library/react';
import type { DashboardModel } from '@/domain/dashboard-model';
import { ExpenseDonut } from './ExpenseDonut';
import { TrendChart } from './TrendChart';

const row = (label: string, income: number, expense: number) => ({
  range: { start: '2026-01-01', end: '2026-01-31' }, label, income, expense, net: income - expense, incomeCount: 1, expenseCount: 1,
});
const trend: DashboardModel['trend'] = [
  row('مهر', 0, 0), row('آبان', 200_000_000, 50_000_000), row('آذر', 350_000_000, 60_500_000),
  row('دی', 0, 0), row('بهمن', 0, 0), row('اسفند', 0, 0),
];

describe('TrendChart', () => {
  it('exposes every month as an accessible table with the exact amounts', () => {
    render(<TrendChart trend={trend} unit="toman" />);
    const table = screen.getByRole('table', { name: /روند درآمد و هزینه/ });
    const azar = within(table).getByRole('row', { name: /آذر/ });
    expect(azar).toHaveTextContent('۳۵٬۰۰۰٬۰۰۰');
    expect(azar).toHaveTextContent('۶٬۰۵۰٬۰۰۰');
    expect(within(table).getAllByRole('row')).toHaveLength(7); // header + 6 months
  });
  it('all-zero data → message instead of an empty chart, and no NaN anywhere', () => {
    const { container } = render(<TrendChart trend={trend.map((t) => row(t.label, 0, 0))} unit="toman" />);
    expect(screen.getByText('داده‌ای برای این بازه وجود ندارد')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/NaN|Infinity/);
  });
});

describe('ExpenseDonut', () => {
  const slices = [
    { categoryId: 'a', name: 'خوراک', color: '#f97316', total: 600_000, shareBp: 6000 },
    { categoryId: 'b', name: 'قبض', color: '#3b82f6', total: 300_000, shareBp: 3000 },
    { categoryId: 'other', name: 'سایر', color: '#94a3b8', total: 100_000, shareBp: 1000 },
  ];
  it('lists each slice with amount and percent; percents add up to 100', () => {
    render(<ExpenseDonut slices={slices} unit="toman" />);
    const list = screen.getByRole('list', { name: 'سهم دسته‌ها از هزینه' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('خوراک');
    expect(items[0]).toHaveTextContent('۶۰٪');
    expect(items[2]).toHaveTextContent('سایر');
    const sum = items.reduce((s, li) => s + Number((li.textContent!.match(/([۰-۹]+)٪/)?.[1] ?? '').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))), 0);
    expect(sum).toBe(100);
  });
  it('no expenses → message, no NaN', () => {
    const { container } = render(<ExpenseDonut slices={[]} unit="toman" />);
    expect(screen.getByText('هزینه‌ای در این ماه ثبت نشده')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/NaN/);
  });
});
