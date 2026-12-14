import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ToastProvider } from '@/components/ui/toast';
import { DbProvider } from '@/data/hooks/db-context';
import { setCategoryBudget, setOverallBudget } from '@/data/repos/budgets.repo';
import { createTransaction } from '@/data/repos/transactions.repo';
import { createTestDb } from '@/data/test-utils';
import { useUiStore } from '@/stores/ui.store';
import { DashboardPage } from './DashboardPage';

type Db = ReturnType<typeof createTestDb>;
let n = 0;
const base = { type: 'expense' as const, currency: 'IRR', rate: null, categoryId: 'cat-food' };
const add = (db: Db, o: Partial<Parameters<typeof createTransaction>[1]> & { amount: number; date: string }) =>
  createTransaction(db, { id: `x${++n}`, reason: 'تست', ...base, ...o });
const toman = (t: number) => t * 10; // rial

function mount(db: Db) {
  return render(<MemoryRouter><DbProvider db={db}><ToastProvider><DashboardPage /></ToastProvider></DbProvider></MemoryRouter>);
}
const card = (name: string) => screen.getByRole('group', { name });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 12, 0, 0)); // 5 Dec 2026 = 14 Azar 1405
  useUiStore.setState({ txDialog: { open: false, editing: null } });
});
afterEach(() => vi.useRealTimers());

describe('DashboardPage', () => {
  it('shows exact month, balance, day and year numbers computed from the stored rows', async () => {
    const db = createTestDb();
    await add(db, { type: 'income', amount: toman(35_000_000), date: '2026-12-05', categoryId: 'cat-salary' }); // today
    await add(db, { type: 'income', amount: toman(20_000_000), date: '2026-11-10', categoryId: 'cat-salary' }); // Aban (prev month)
    await add(db, { amount: toman(1_200_000), date: '2026-12-01' });
    await add(db, { amount: 5000, currency: 'USD', rate: toman(95_000), date: '2026-12-02' }); // 50 USD → 4,750,000 toman
    await add(db, { amount: toman(100_000), date: '2026-12-10' }); // future, same month
    mount(db);
    await screen.findByRole('group', { name: 'درآمد ماه' });
    expect(card('درآمد ماه')).toHaveTextContent('۳۵٬۰۰۰٬۰۰۰');
    expect(card('هزینه ماه')).toHaveTextContent('۶٬۰۵۰٬۰۰۰'); // 1.2M + 4.75M + 0.1M future
    expect(card('موجودی کل')).toHaveTextContent('۴۹٬۰۵۰٬۰۰۰'); // future row excluded
    expect(card('درآمد ماه')).toHaveTextContent('۷۵٪'); // 35M vs 20M
    expect(card('هزینه ماه')).toHaveTextContent('—'); // nothing spent last month
    expect(screen.getByText('شامل ۱ تراکنش آینده')).toBeInTheDocument();
    expect(card('امروز')).toHaveTextContent('۳۵٬۰۰۰٬۰۰۰');
    expect(card('امسال ۱۴۰۵')).toHaveTextContent('۵۵٬۰۰۰٬۰۰۰');
  });

  it('odd rial amounts keep their one decimal', async () => {
    const db = createTestDb();
    await add(db, { amount: 5, currency: 'USD', rate: 950010, date: '2026-12-02' }); // 0.05 USD → 47500.5 rial
    mount(db);
    await screen.findByRole('group', { name: 'هزینه ماه' });
    expect(card('هزینه ماه')).toHaveTextContent('۴٬۷۵۰٫۱');
  });

  it('no future note when nothing is in the future', async () => {
    const db = createTestDb();
    await add(db, { amount: 1000, date: '2026-12-01' });
    mount(db);
    await screen.findByRole('group', { name: 'هزینه ماه' });
    expect(screen.queryByText(/تراکنش آینده/)).not.toBeInTheDocument();
  });

  it('empty database → friendly empty state, its button opens the add dialog', async () => {
    mount(createTestDb());
    fireEvent.click(await screen.findByRole('button', { name: 'ثبت اولین تراکنش' }));
    expect(useUiStore.getState().txDialog.open).toBe(true);
    expect(screen.queryByRole('group', { name: 'درآمد ماه' })).not.toBeInTheDocument();
  });

  it('cards update live when a row is added, without reloading', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(1000), date: '2026-12-01' });
    mount(db);
    await screen.findByRole('group', { name: 'هزینه ماه' });
    expect(card('هزینه ماه')).toHaveTextContent('۱٬۰۰۰');
    await add(db, { amount: toman(500), date: '2026-12-02' });
    await waitFor(() => expect(card('هزینه ماه')).toHaveTextContent('۱٬۵۰۰'));
  });

  it('a deleted row disappears from the cards', async () => {
    const db = createTestDb();
    const t = await add(db, { amount: toman(700), date: '2026-12-01' });
    await add(db, { amount: toman(300), date: '2026-12-02' });
    mount(db);
    await screen.findByRole('group', { name: 'هزینه ماه' });
    const { softDeleteTransaction } = await import('@/data/repos/transactions.repo');
    await softDeleteTransaction(db, t.id);
    await waitFor(() => expect(within(card('هزینه ماه')).queryByText('۱٬۰۰۰')).not.toBeInTheDocument());
    expect(card('هزینه ماه')).toHaveTextContent('۳۰۰');
  });
  it('recent list shows 5 newest rows with a future badge and a link to the history page', async () => {
    const db = createTestDb();
    for (let d = 1; d <= 6; d++) await add(db, { amount: toman(d * 100), date: `2026-12-0${d}`, reason: `ردیف${d}` });
    await add(db, { amount: toman(1), date: '2026-12-20', reason: 'آینده‌دار' });
    mount(db);
    const list = await screen.findByRole('list', { name: 'آخرین تراکنش‌ها' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(items[0]).toHaveTextContent('آینده‌دار');
    expect(items[0]).toHaveTextContent('آینده');
    expect(within(list).queryByText('ردیف1')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /همهٔ تراکنش‌ها/ })).toHaveAttribute('href', '/transactions');
  });

  it('quick report: month, year and custom range totals come from the same rows', async () => {
    const db = createTestDb();
    await add(db, { type: 'income', amount: toman(1000), date: '2026-12-02', categoryId: 'cat-salary' });
    await add(db, { amount: toman(400), date: '2026-12-03' });
    await add(db, { amount: toman(250), date: '2026-03-25' }); // Farvardin 1405 → this Jalali year
    mount(db);
    const box = await screen.findByRole('group', { name: 'گزارش سریع' });
    expect(box).toHaveTextContent('۴۰۰'); // default: current month
    expect(box).not.toHaveTextContent('۶۵۰');
    fireEvent.change(within(box).getByLabelText('بازه'), { target: { value: 'year' } });
    expect(box).toHaveTextContent('۶۵۰');
    expect(within(box).getByRole('link', { name: 'مشاهده گزارش' })).toHaveAttribute('href', '/reports/yearly?d=2026-12-05');
    expect(within(box).getByRole('button', { name: 'خروجی PDF' })).toBeEnabled();
  });

  it('quick report «همه» sums every live row and offers a PDF but no page link', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(400), date: '2026-12-03' });
    await add(db, { amount: toman(250), date: '2020-03-25' });
    mount(db);
    const box = await screen.findByRole('group', { name: 'گزارش سریع' });
    fireEvent.change(within(box).getByLabelText('بازه'), { target: { value: 'all' } });
    expect(box).toHaveTextContent('۶۵۰');
    expect(within(box).queryByRole('link', { name: 'مشاهده گزارش' })).not.toBeInTheDocument();
    expect(within(box).getByRole('button', { name: 'خروجی PDF' })).toBeEnabled();
  });

  it('quick report: an invalid custom range disables the PDF', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(400), date: '2026-12-03' });
    mount(db);
    const box = await screen.findByRole('group', { name: 'گزارش سریع' });
    fireEvent.change(within(box).getByLabelText('بازه'), { target: { value: 'range' } });
    const from = within(box).getByLabelText('از تاریخ');
    fireEvent.change(from, { target: { value: '۱۴۰۵/۱۳/۴۵' } });
    fireEvent.blur(from);
    expect(within(box).getByRole('button', { name: 'خروجی PDF' })).toBeDisabled();
  });

  it('budget placeholder points to the budget page', async () => {
    const db = createTestDb();
    await add(db, { amount: 1000, date: '2026-12-01' });
    mount(db);
    const box = await screen.findByRole('group', { name: 'بودجهٔ ماه' });
    expect(box).toHaveTextContent('بودجه‌ای تعریف نشده است');
    expect(within(box).getByRole('link', { name: /تعریف بودجه/ })).toHaveAttribute('href', '/budget');
  });
  it('review: income and expense rows differ by sign, not only by colour', async () => {
    const db = createTestDb();
    await add(db, { type: 'income', amount: toman(900), date: '2026-12-01', reason: 'ورودی', categoryId: 'cat-salary' });
    await add(db, { amount: toman(300), date: '2026-12-02', reason: 'خروجی' });
    mount(db);
    const list = await screen.findByRole('list', { name: 'آخرین تراکنش‌ها' });
    expect(within(list).getByText('خروجی').closest('li')).toHaveTextContent('−۳۰۰');
    expect(within(list).getByText('ورودی').closest('li')).toHaveTextContent('+۹۰۰');
  });

  it('review: the unit is stated on the page, and the month change says it is vs the whole previous month', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(1000), date: '2026-11-10' });
    await add(db, { amount: toman(500), date: '2026-12-02' });
    mount(db);
    await screen.findByRole('group', { name: 'هزینه ماه' });
    expect(screen.getByText('مبالغ به تومان')).toBeInTheDocument();
    expect(card('هزینه ماه')).toHaveTextContent('نسبت به کل ماه قبل');
  });

  it('review: a typed invalid date blanks the custom-range totals and the report link instead of keeping the old range', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(400), date: '2026-12-03' });
    mount(db);
    const box = await screen.findByRole('group', { name: 'گزارش سریع' });
    fireEvent.change(within(box).getByLabelText('بازه'), { target: { value: 'range' } });
    const from = within(box).getByLabelText('از تاریخ');
    fireEvent.change(from, { target: { value: '۱۴۰۵/۱۳/۴۵' } });
    fireEvent.blur(from);
    expect(await within(box).findByText(/بازهٔ تاریخ معتبر نیست/)).toBeInTheDocument();
    expect(box).not.toHaveTextContent('۴۰۰');
    expect(within(box).queryByRole('link', { name: 'مشاهده گزارش' })).not.toBeInTheDocument();
  });
  it('quick report link carries the chosen period into the URL', async () => {
    const db = createTestDb();
    await add(db, { amount: toman(400), date: '2026-12-03' });
    mount(db);
    const box = await screen.findByRole('group', { name: 'گزارش سریع' });
    expect(within(box).getByRole('link', { name: 'مشاهده گزارش' })).toHaveAttribute('href', '/reports/monthly?d=2026-12-05');
    fireEvent.change(within(box).getByLabelText('بازه'), { target: { value: 'year' } });
    expect(within(box).getByRole('link', { name: 'مشاهده گزارش' })).toHaveAttribute('href', '/reports/yearly?d=2026-12-05');
    fireEvent.change(within(box).getByLabelText('بازه'), { target: { value: 'range' } });
    const from = within(box).getByLabelText('از تاریخ');
    fireEvent.change(from, { target: { value: '۱۴۰۵/۰۹/۰۱' } });
    fireEvent.blur(from);
    expect(within(box).getByRole('link', { name: 'مشاهده گزارش' })).toHaveAttribute('href', '/reports/range?from=2026-11-22&to=2026-12-05');
  });

  describe('budget card', () => {
    it('shows the overall cap with usage text, and links to the budget page', async () => {
      const db = createTestDb();
      await add(db, { amount: toman(850_000), date: '2026-12-02' });
      await setOverallBudget(db, toman(1_000_000));
      mount(db);
      const box = await screen.findByRole('group', { name: 'بودجهٔ ماه' });
      await waitFor(() => expect(box).toHaveTextContent('۸۵٪ مصرف شده — نزدیک سقف'));
      expect(within(box).getByRole('progressbar', { name: 'مصرف سقف کل' })).toHaveAttribute('aria-valuenow', '85');
      expect(within(box).getByRole('link', { name: /مدیریت بودجه/ })).toHaveAttribute('href', '/budget');
    });

    it('lists at most three capped categories, the closest to their cap first; archived ones are left out', async () => {
      const db = createTestDb();
      const cats = ['cat-food', 'cat-transport', 'cat-bills', 'cat-health', 'cat-shopping'];
      const spent = [10, 90, 50, 70, 95];
      for (const [i, c] of cats.entries()) { await add(db, { amount: toman(spent[i]!), date: '2026-12-02', categoryId: c }); await setCategoryBudget(db, c, toman(100)); }
      const { removeCategory } = await import('@/data/repos/categories.repo');
      await removeCategory(db, 'cat-shopping'); // has a transaction → archived
      mount(db);
      const box = await screen.findByRole('group', { name: 'بودجهٔ ماه' });
      await waitFor(() => expect(within(box).getAllByRole('progressbar')).toHaveLength(3));
      const labels = within(box).getAllByRole('progressbar').map((b) => b.getAttribute('aria-label'));
      expect(labels).toEqual(['مصرف سقف حمل‌ونقل', 'مصرف سقف سلامت', 'مصرف سقف قبوض']);
    });

    it('past the cap it says how far, and updates at once when a transaction is added', async () => {
      const db = createTestDb();
      await add(db, { amount: toman(900), date: '2026-12-02' });
      await setOverallBudget(db, toman(1_000));
      mount(db);
      const box = await screen.findByRole('group', { name: 'بودجهٔ ماه' });
      await waitFor(() => expect(box).toHaveTextContent('نزدیک سقف'));
      await add(db, { amount: toman(300), date: '2026-12-03' });
      await waitFor(() => expect(box).toHaveTextContent('از سقف گذشته: ۲۰۰ تومان'));
    });
  });
});
