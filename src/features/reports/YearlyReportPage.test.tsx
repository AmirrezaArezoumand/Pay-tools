import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { ToastProvider } from '@/components/ui/toast';
import { DbProvider } from '@/data/hooks/db-context';
import { createTransaction } from '@/data/repos/transactions.repo';
import { createTestDb } from '@/data/test-utils';
import { useUiStore } from '@/stores/ui.store';
import { YearlyReportPage } from './YearlyReportPage';

type Db = ReturnType<typeof createTestDb>;
let n = 0;
const add = (db: Db, o: { amount: number; date: string; type?: 'income' | 'expense'; categoryId?: string }) =>
  createTransaction(db, { id: `y${++n}`, type: 'expense', currency: 'IRR', rate: null, categoryId: 'cat-food', reason: 'تست', ...o });
const toman = (t: number) => t * 10;

const Where = () => <p data-testid="loc">{useLocation().pathname + useLocation().search}</p>;
function mount(db: Db, url = '/reports/yearly') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <DbProvider db={db}><ToastProvider>
        <Routes><Route path="/reports/yearly" element={<YearlyReportPage />} /></Routes>
        <Where />
      </ToastProvider></DbProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 12, 0, 0)); // 14 Azar 1405 → 9 months have started
  useUiStore.getState().resetHistoryFilter();
});
afterEach(() => vi.useRealTimers());

describe('YearlyReportPage', () => {
  it('shows the year, exact totals, and one row per month that adds up to the year', async () => {
    const db = createTestDb();
    await add(db, { type: 'income', amount: toman(1000), date: '2026-04-10', categoryId: 'cat-salary' }); // Farvardin
    await add(db, { amount: toman(300), date: '2026-12-01' }); // Azar
    await add(db, { amount: 47_501, date: '2026-11-21' }); // 30 Aban, odd rial
    await add(db, { amount: toman(999), date: '2026-03-20' }); // 29 Esfand 1404 → previous year
    mount(db);
    expect(await screen.findByRole('heading', { level: 1, name: 'گزارش مالی سالانه — ۱۴۰۵' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'درآمد' })).toHaveTextContent('۱٬۰۰۰');
    expect(screen.getByRole('group', { name: 'هزینه' })).toHaveTextContent('۵٬۰۵۰٫۱'); // 300 + 4750.1
    const months = within(screen.getByRole('list', { name: 'خلاصهٔ ماه‌های سال' })).getAllByRole('listitem');
    expect(months).toHaveLength(12);
    expect(months[0]).toHaveTextContent('فروردین');
    expect(months[0]).toHaveTextContent('۱٬۰۰۰');
    expect(months[7]).toHaveTextContent('آبان');
    expect(months[7]).toHaveTextContent('۴٬۷۵۰٫۱');
    expect(within(months[8]!).getByRole('link', { name: /آذر/ })).toHaveAttribute('href', '/reports/monthly?d=2026-11-22');
  });

  it('averages and maxima use only months that have started — Bahman income is ignored', async () => {
    const db = createTestDb();
    await add(db, { type: 'income', amount: toman(900), date: '2026-04-10', categoryId: 'cat-salary' }); // Farvardin
    await add(db, { type: 'income', amount: toman(50_000), date: '2027-02-10', categoryId: 'cat-salary' }); // Bahman: future
    mount(db);
    const stats = await screen.findByRole('group', { name: 'آمار سال' });
    expect(stats).toHaveTextContent('۱۰۰'); // 900 / 9 elapsed months
    expect(stats).toHaveTextContent('فروردین'); // max income month, not Bahman
    expect(stats).not.toHaveTextContent('بهمن');
    expect(stats).toHaveTextContent('بر پایهٔ ۹ ماه گذشته');
  });

  it('previous / next move by whole years', async () => {
    const db = createTestDb();
    mount(db);
    await screen.findByRole('heading', { level: 1, name: /۱۴۰۵/ });
    fireEvent.click(screen.getByRole('button', { name: 'سال قبل' }));
    expect(await screen.findByRole('heading', { level: 1, name: /۱۴۰۴/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'سال بعد' }));
    fireEvent.click(screen.getByRole('button', { name: 'سال بعد' }));
    expect(await screen.findByRole('heading', { level: 1, name: /۱۴۰۶/ })).toBeInTheDocument();
  });

  it('a year that has not started and an empty year show messages, dashes and no NaN', async () => {
    const db = createTestDb();
    const { container } = mount(db, '/reports/yearly?d=2027-06-01'); // 1406
    await screen.findByRole('heading', { level: 1, name: /۱۴۰۶/ });
    const stats = screen.getByRole('group', { name: 'آمار سال' });
    expect(stats).toHaveTextContent('—');
    expect(screen.getByText('داده‌ای برای این بازه وجود ندارد')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/NaN|Infinity/);
  });

  it('the chart exposes all 12 months as a text table', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(100), date: '2026-12-01' });
    mount(db);
    const table = await screen.findByRole('table', { name: /روند درآمد و هزینه/ });
    expect(within(table).getAllByRole('row')).toHaveLength(13);
  });

  it('a broken ?d= shows the notice and the current year', async () => {
    const db = createTestDb();
    mount(db, '/reports/yearly?d=nope');
    expect(await screen.findByRole('heading', { level: 1, name: /۱۴۰۵/ })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'پیام بازه' })).toBeInTheDocument();
  });
});
