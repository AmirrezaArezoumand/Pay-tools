import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { ToastProvider } from '@/components/ui/toast';
import { DbProvider } from '@/data/hooks/db-context';
import { createTransaction } from '@/data/repos/transactions.repo';
import { createTestDb } from '@/data/test-utils';
import { useUiStore } from '@/stores/ui.store';
import { RangeReportPage } from './RangeReportPage';

type Db = ReturnType<typeof createTestDb>;
let n = 0;
const add = (db: Db, o: { amount: number; date: string; type?: 'income' | 'expense'; categoryId?: string }) =>
  createTransaction(db, { id: `r${++n}`, type: 'expense', currency: 'IRR', rate: null, categoryId: 'cat-food', reason: 'تست', ...o });
const toman = (t: number) => t * 10;

const Where = () => <p data-testid="loc">{useLocation().pathname + useLocation().search}</p>;
function mount(db: Db, url = '/reports/range') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <DbProvider db={db}><ToastProvider>
        <Routes><Route path="/reports/range" element={<RangeReportPage />} /></Routes>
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

describe('RangeReportPage', () => {
  it('counts exactly the rows inside from..to, both ends included', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(1), date: '2026-11-09' }); // before
    await add(db, { amount: toman(20), date: '2026-11-10' }); // first day
    await add(db, { amount: toman(300), date: '2026-11-15' }); // last day
    await add(db, { amount: toman(4000), date: '2026-11-16' }); // after
    mount(db, '/reports/range?from=2026-11-10&to=2026-11-15');
    expect(await screen.findByRole('heading', { level: 1, name: /گزارش بازه/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'هزینه' })).toHaveTextContent('۳۲۰');
    expect(within(screen.getByRole('table', { name: /روزانه/ })).getAllByRole('row')).toHaveLength(1 + 6);
  });

  it('a one-day range works', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(70), date: '2026-12-05' });
    mount(db, '/reports/range?from=2026-12-05&to=2026-12-05');
    expect(await screen.findByRole('group', { name: 'هزینه' })).toHaveTextContent('۷۰');
  });

  it('without params it starts on the current month', async () => {
    const db = createTestDb();
    mount(db);
    expect(await screen.findByLabelText('از تاریخ')).toHaveValue('۱۴۰۵/۰۹/۰۱');
    expect(screen.getByLabelText('تا تاریخ')).toHaveValue('۱۴۰۵/۰۹/۳۰');
  });

  it('changing a date updates the URL; the range survives in it', async () => {
    const db = createTestDb();
    mount(db, '/reports/range?from=2026-11-10&to=2026-11-15');
    const to = await screen.findByLabelText('تا تاریخ');
    fireEvent.change(to, { target: { value: '۱۴۰۵/۰۹/۰۸' } }); // 2026-11-29
    fireEvent.blur(to);
    await screen.findByRole('heading', { level: 1, name: /گزارش بازه/ });
    expect(loc()).toBe('/reports/range?from=2026-11-10&to=2026-11-29');
  });

  it('a half-typed or inverted range blanks the numbers and keeps the URL untouched', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(55), date: '2026-11-12' });
    mount(db, '/reports/range?from=2026-11-10&to=2026-11-15');
    const from = await screen.findByLabelText('از تاریخ');
    fireEvent.change(from, { target: { value: '۱۴۰۵/۱۳/۴۵' } });
    fireEvent.blur(from);
    expect(await screen.findByText(/تاریخ را درست وارد کنید/)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'هزینه' })).not.toBeInTheDocument();
    expect(loc()).toBe('/reports/range?from=2026-11-10&to=2026-11-15');
    fireEvent.change(from, { target: { value: '۱۴۰۵/۰۹/۲۰' } }); // valid but after «to» (24 Aban)
    fireEvent.blur(from);
    expect(await screen.findByText(/شروع را قبل از پایان بگذارید/)).toBeInTheDocument();
  });

  it('keeps the typed text and flags the field instead of remounting it', async () => {
    const db = createTestDb();
    mount(db, '/reports/range?from=2026-11-10&to=2026-11-15');
    const from = await screen.findByLabelText('از تاریخ');
    fireEvent.change(from, { target: { value: '۱۴۰۵/۱۳/۴۵' } });
    fireEvent.blur(from);
    await screen.findByText(/تاریخ را درست وارد کنید/);
    const again = screen.getByLabelText('از تاریخ');
    expect(again).toBe(from);
    expect(again).toHaveValue('۱۴۰۵/۱۳/۴۵');
    expect(again).toHaveAttribute('aria-invalid', 'true');
  });

  it('retyping the original value after a bad one still commits a later change', async () => {
    const db = createTestDb();
    mount(db, '/reports/range?from=2026-11-10&to=2026-11-15');
    const to = await screen.findByLabelText('تا تاریخ');
    fireEvent.change(to, { target: { value: 'abc' } });
    fireEvent.blur(to);
    await screen.findByText(/تاریخ را درست وارد کنید/);
    const from = screen.getByLabelText('از تاریخ');
    fireEvent.change(from, { target: { value: '۱۴۰۵/۰۸/۲۱' } }); // 2026-11-12
    fireEvent.blur(from);
    fireEvent.change(to, { target: { value: '۱۴۰۵/۰۸/۲۴' } }); // the original «to» again (2026-11-15)
    fireEvent.blur(to);
    await screen.findByRole('group', { name: 'هزینه' });
    expect(loc()).toBe('/reports/range?from=2026-11-12&to=2026-11-15');
  });

  it('does not remount the pickers when a valid change is committed to the URL', async () => {
    const db = createTestDb();
    mount(db, '/reports/range?from=2026-11-10&to=2026-11-15');
    const to = await screen.findByLabelText('تا تاریخ');
    to.focus();
    fireEvent.change(to, { target: { value: '۱۴۰۵/۰۹/۰۸' } });
    fireEvent.blur(to);
    await waitFor(() => expect(loc()).toBe('/reports/range?from=2026-11-10&to=2026-11-29'));
    expect(screen.getByLabelText('تا تاریخ')).toBe(to);
  });

  it('a long range replaces the daily chart with a pointer to the yearly report', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(10), date: '2026-05-01' });
    mount(db, '/reports/range?from=2026-01-01&to=2026-12-31');
    expect(await screen.findByText(/برای بازهٔ بلند از گزارش سالانه استفاده کنید/)).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: /روزانه/ })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'هزینه' })).toHaveTextContent('۱۰'); // totals still shown
  });

  it('exactly 62 days still gets the chart, 63 does not', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(10), date: '2026-05-02' });
    const { unmount } = mount(db, '/reports/range?from=2026-05-01&to=2026-07-01'); // 62 days
    expect(await screen.findByRole('table', { name: /روزانه/ })).toBeInTheDocument();
    unmount();
    mount(db, '/reports/range?from=2026-05-01&to=2026-07-02'); // 63 days
    expect(await screen.findByText(/برای بازهٔ بلند/)).toBeInTheDocument();
  });

  it('a malformed range shows the notice and the current month', async () => {
    const db = createTestDb();
    mount(db, '/reports/range?from=2026-11-20&to=2026-11-01');
    expect(await screen.findByRole('status', { name: 'پیام بازه' })).toBeInTheDocument();
    expect(screen.getByLabelText('از تاریخ')).toHaveValue('۱۴۰۵/۰۹/۰۱');
  });

  it('the PDF button is enabled for a good range and disabled while the draft is invalid', async () => {
    const db = createTestDb();
    mount(db, '/reports/range?from=2026-11-10&to=2026-11-15');
    expect(await screen.findByRole('button', { name: 'خروجی PDF' })).toBeEnabled();
    const from = screen.getByLabelText('از تاریخ');
    fireEvent.change(from, { target: { value: 'abc' } });
    fireEvent.blur(from);
    await screen.findByText(/تاریخ را درست وارد کنید/);
    expect(screen.getByRole('button', { name: 'خروجی PDF' })).toBeDisabled();
  });
});
