import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ToastProvider } from '@/components/ui/toast';
import { DbProvider } from '@/data/hooks/db-context';
import { listBudgets } from '@/data/repos/budgets.repo';
import { setSetting } from '@/data/repos/settings.repo';
import { createTransaction } from '@/data/repos/transactions.repo';
import { createTestDb } from '@/data/test-utils';
import { BudgetPage } from './BudgetPage';

type Db = ReturnType<typeof createTestDb>;
const mount = (db: Db) => render(<MemoryRouter><DbProvider db={db}><ToastProvider><BudgetPage /></ToastProvider></DbProvider></MemoryRouter>);
const spend = (db: Db, toman: number, o: { categoryId?: string; date?: string } = {}) =>
  createTransaction(db, { id: `s${Math.random()}`, type: 'expense', amount: toman * 10, currency: 'IRR', rate: null, reason: 'r', categoryId: o.categoryId ?? 'cat-food', date: o.date ?? '2026-12-02' });
const overall = () => screen.findByRole('group', { name: 'سقف کل ماه' });
const limitOf = async (db: Db, id: string | null) => (await listBudgets(db)).find((b) => b.categoryId === id)?.limit;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 12, 0, 0)); // 14 Azar 1405
});
afterEach(() => vi.useRealTimers());

describe('BudgetPage', () => {
  it('names the month and shows an empty state without caps', async () => {
    mount(createTestDb());
    expect(await screen.findByRole('heading', { name: /بودجهٔ آذر ۱۴۰۵/ })).toBeInTheDocument();
    expect(within(await overall()).getByText('سقفی تعریف نشده')).toBeInTheDocument();
  });

  it('saves the overall cap in the display unit (toman → rial) and shows usage with text, not colour alone', async () => {
    const db = createTestDb();
    await spend(db, 400_000);
    mount(db);
    const g = await overall();
    fireEvent.change(within(g).getByRole('textbox', { name: 'سقف کل ماه' }), { target: { value: '۱٬۰۰۰٬۰۰۰' } });
    fireEvent.click(within(g).getByRole('button', { name: 'ذخیره' }));
    await waitFor(async () => expect(await limitOf(db, null)).toBe(10_000_000));
    expect(await within(g).findByText(/۴۰٪ مصرف شده/)).toBeInTheDocument();
    expect(within(g).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
  });

  it('shows the warning at 80% and the overrun amount past 100%', async () => {
    const db = createTestDb();
    await spend(db, 850_000);
    mount(db);
    const g = await overall();
    fireEvent.change(within(g).getByRole('textbox', { name: 'سقف کل ماه' }), { target: { value: '1000000' } });
    fireEvent.click(within(g).getByRole('button', { name: 'ذخیره' }));
    expect(await within(g).findByText(/نزدیک سقف/, {}, { timeout: 4000 })).toBeInTheDocument();
    await spend(db, 250_000);
    expect(await within(g).findByText(/از سقف گذشته: ۱۰۰٬۰۰۰/, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(within(g).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100'); // the bar stops at full
  });

  it('caps one category, and clearing (after confirmation) removes only that cap', async () => {
    const db = createTestDb();
    await spend(db, 200_000);
    mount(db);
    const row = await screen.findByRole('group', { name: 'سقف خوراک' });
    fireEvent.change(within(row).getByRole('textbox', { name: 'سقف خوراک' }), { target: { value: '500000' } });
    fireEvent.click(within(row).getByRole('button', { name: 'ذخیره' }));
    await waitFor(async () => expect(await limitOf(db, 'cat-food')).toBe(5_000_000));
    fireEvent.click(await within(row).findByRole('button', { name: 'حذف سقف' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'حذف' }));
    await waitFor(async () => expect(await limitOf(db, 'cat-food')).toBeUndefined());
  });

  it.each([['', 'مبلغ را وارد کنید'], ['0', 'سقف باید بیشتر از صفر باشد'], ['abc', 'مبلغ نامعتبر است'], ['-5', 'مبلغ نامعتبر است'], ['۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۲', 'مبلغ نامعتبر است']])('rejects %j', async (value, message) => {
    const db = createTestDb();
    mount(db);
    const g = await overall();
    fireEvent.change(within(g).getByRole('textbox', { name: 'سقف کل ماه' }), { target: { value } });
    fireEvent.click(within(g).getByRole('button', { name: 'ذخیره' }));
    expect(await within(g).findByText(message)).toBeInTheDocument();
    expect(await limitOf(db, null)).toBeUndefined();
  });

  it('rial mode: the typed number is rial as is', async () => {
    const db = createTestDb();
    await setSetting(db, 'displayUnit', 'rial');
    mount(db);
    const g = await overall();
    fireEvent.change(within(g).getByRole('textbox', { name: 'سقف کل ماه' }), { target: { value: '12500' } });
    fireEvent.click(within(g).getByRole('button', { name: 'ذخیره' }));
    await waitFor(async () => expect(await limitOf(db, null)).toBe(12_500));
  });

  it('a double click calls the repository once (the guard, not idempotence, is what is tested)', async () => {
    const repo = await import('@/data/repos/budgets.repo');
    let release: () => void = () => {};
    const spy = vi.spyOn(repo, 'setOverallBudget').mockImplementation(() => new Promise<void>((res) => { release = res; }));
    const db = createTestDb();
    mount(db);
    const g = await overall();
    fireEvent.change(within(g).getByRole('textbox', { name: 'سقف کل ماه' }), { target: { value: '100' } });
    const save = within(g).getByRole('button', { name: 'ذخیره' });
    fireEvent.click(save); fireEvent.click(save);
    expect(spy).toHaveBeenCalledTimes(1);
    release();
    spy.mockRestore();
  });

  it('removing a cap asks first; cancelling keeps it', async () => {
    const db = createTestDb();
    const { setOverallBudget } = await import('@/data/repos/budgets.repo');
    await setOverallBudget(db, 10_000_000);
    mount(db);
    const g = await overall();
    fireEvent.click(await within(g).findByRole('button', { name: 'حذف سقف' }));
    const dlg = await screen.findByRole('dialog');
    expect(await limitOf(db, null)).toBe(10_000_000); // not yet
    fireEvent.click(within(dlg).getByRole('button', { name: 'انصراف' }));
    expect(await limitOf(db, null)).toBe(10_000_000);
    fireEvent.click(await within(g).findByRole('button', { name: 'حذف سقف' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'حذف' }));
    await waitFor(async () => expect(await limitOf(db, null)).toBeUndefined());
  });

  it('notes future rows in the month, and the month follows the calendar', async () => {
    const db = createTestDb();
    await spend(db, 100_000, { date: '2026-12-20' });
    mount(db);
    expect(await screen.findByText('شامل ۱ تراکنش آینده')).toBeInTheDocument();
  });

  it('income categories have no cap row; an archived category with a cap is listed as archived', async () => {
    const db = createTestDb();
    await spend(db, 1);
    const { removeCategory } = await import('@/data/repos/categories.repo');
    const { setCategoryBudget } = await import('@/data/repos/budgets.repo');
    await setCategoryBudget(db, 'cat-food', 1_000_000);
    await removeCategory(db, 'cat-food'); // has a transaction → archived
    mount(db);
    await overall();
    expect(screen.queryByRole('group', { name: 'سقف حقوق' })).toBeNull();
    const row = await screen.findByRole('group', { name: 'سقف خوراک' });
    expect(within(row).getByText('بایگانی‌شده')).toBeInTheDocument();
  });
});
