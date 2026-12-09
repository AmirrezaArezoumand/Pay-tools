import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { ToastProvider } from '@/components/ui/toast';
import { DbProvider } from '@/data/hooks/db-context';
import { createTransaction } from '@/data/repos/transactions.repo';
import { createTestDb } from '@/data/test-utils';
import { useUiStore } from '@/stores/ui.store';
import { MonthlyReportPage } from './MonthlyReportPage';

type Db = ReturnType<typeof createTestDb>;
let n = 0;
const add = (db: Db, o: { amount: number; date: string; type?: 'income' | 'expense'; categoryId?: string; reason?: string }) =>
  createTransaction(db, { id: `m${++n}`, type: 'expense', currency: 'IRR', rate: null, categoryId: 'cat-food', reason: 'تست', ...o });
const toman = (t: number) => t * 10;

const Where = () => <p data-testid="loc">{useLocation().pathname + useLocation().search}</p>;
function mount(db: Db, url = '/reports/monthly') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <DbProvider db={db}><ToastProvider>
        <Routes>
          <Route path="/reports/monthly" element={<MonthlyReportPage />} />
          <Route path="/transactions" element={<p>history</p>} />
        </Routes>
        <Where />
      </ToastProvider></DbProvider>
    </MemoryRouter>,
  );
}
const loc = () => screen.getByTestId('loc').textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 12, 0, 0)); // 14 Azar 1405
  useUiStore.getState().resetHistoryFilter();
});
afterEach(() => vi.useRealTimers());

describe('MonthlyReportPage', () => {
  it('defaults to the current month with exact numbers', async () => {
    const db = createTestDb();
    await add(db, { type: 'income', amount: toman(5_000_000), date: '2026-12-02', categoryId: 'cat-salary' });
    await add(db, { amount: 47_501, date: '2026-12-03' }); // odd rial
    await add(db, { amount: toman(900), date: '2026-11-21' }); // 30 Aban → not in Azar
    mount(db);
    expect(await screen.findByRole('heading', { level: 1, name: 'گزارش مالی ماهانه — آذر ۱۴۰۵' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'درآمد' })).toHaveTextContent('۵٬۰۰۰٬۰۰۰');
    expect(screen.getByRole('group', { name: 'هزینه' })).toHaveTextContent('۴٬۷۵۰٫۱');
  });

  it('?d= picks the month containing that day: 30 Aban belongs to Aban', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(900), date: '2026-11-21' });
    await add(db, { amount: toman(100), date: '2026-11-22' }); // 1 Azar
    mount(db, '/reports/monthly?d=2026-11-21');
    expect(await screen.findByRole('heading', { level: 1, name: /آبان ۱۴۰۵/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'هزینه' })).toHaveTextContent('۹۰۰');
    expect(screen.getByRole('group', { name: 'هزینه' })).not.toHaveTextContent('۱٬۰۰۰');
    expect(within(screen.getByRole('table', { name: /روزانه/ })).getAllByRole('row')).toHaveLength(1 + 30); // Aban has 30 days
  });

  it('previous / next move by whole months, across the year boundary', async () => {
    const db = createTestDb();
    mount(db, '/reports/monthly?d=2026-03-21'); // 1 Farvardin 1405
    expect(await screen.findByRole('heading', { level: 1, name: /فروردین ۱۴۰۵/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ماه قبل' }));
    expect(await screen.findByRole('heading', { level: 1, name: /اسفند ۱۴۰۴/ })).toBeInTheDocument();
    expect(loc()).toBe('/reports/monthly?d=2026-03-20'); // last day of Esfand 1404: any day of the month works, the parser finds the month
    fireEvent.click(screen.getByRole('button', { name: 'ماه بعد' }));
    expect(await screen.findByRole('heading', { level: 1, name: /فروردین ۱۴۰۵/ })).toBeInTheDocument();
  });

  it('the month select jumps to that month of the same year', async () => {
    const db = createTestDb();
    mount(db);
    await screen.findByRole('heading', { level: 1 });
    fireEvent.change(screen.getByLabelText('ماه'), { target: { value: '6' } });
    expect(await screen.findByRole('heading', { level: 1, name: /شهریور ۱۴۰۵/ })).toBeInTheDocument();
  });

  it('a broken ?d= shows a notice and the current month, never an error', async () => {
    const db = createTestDb();
    mount(db, '/reports/monthly?d=<script>alert(1)</script>');
    expect(await screen.findByRole('heading', { level: 1, name: /آذر ۱۴۰۵/ })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'پیام بازه' })).toHaveTextContent('تاریخ آدرس معتبر نبود');
    expect(document.body.innerHTML).not.toContain('<script>alert');
  });

  it('an empty month says so, everywhere, with no NaN', async () => {
    const db = createTestDb();
    const { container } = mount(db);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText('در این بازه تراکنشی ثبت نشده است')).toBeInTheDocument();
    expect(screen.getByText('هزینه‌ای در این بازه ثبت نشده')).toBeInTheDocument();
    expect(screen.getByText('داده‌ای برای این بازه وجود ندارد')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/NaN|Infinity/);
  });

  it('clicking a category opens the history filtered by it and by this month', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(100), date: '2026-12-02' });
    mount(db);
    fireEvent.click(await screen.findByRole('button', { name: 'نمایش تراکنش‌های خوراک' }));
    await waitFor(() => expect(loc()).toBe('/transactions'));
    const f = useUiStore.getState().historyFilter;
    expect(f).toMatchObject({ categoryId: 'cat-food', type: 'expense', range: { start: '2026-11-22', end: '2026-12-21' } });
  });

  it('a transaction added later appears without reload', async () => {
    const db = createTestDb();
    mount(db);
    await screen.findByRole('heading', { level: 1 });
    await add(db, { amount: toman(700), date: '2026-12-04', reason: 'تازه' });
    expect(await screen.findByText('تازه')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'هزینه' })).toHaveTextContent('۷۰۰');
  });
  it('goes back to page 1 of the transaction list when the month changes', async () => {
    const db = createTestDb();
    for (let i = 0; i < 60; i++) await add(db, { amount: toman(1), date: '2026-12-03', reason: `آذر ${i}` });
    for (let i = 0; i < 60; i++) await add(db, { amount: toman(1), date: '2026-11-15', reason: `آبان ${i}` });
    mount(db);
    await screen.findByRole('heading', { level: 1, name: /آذر ۱۴۰۵/ });
    fireEvent.click(screen.getByRole('button', { name: 'صفحه بعد' }));
    expect(screen.getByText(/صفحه ۲ از ۲/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ماه قبل' }));
    await screen.findByRole('heading', { level: 1, name: /آبان ۱۴۰۵/ });
    expect(screen.getByText(/صفحه ۱ از ۲/)).toBeInTheDocument();
  });
});
