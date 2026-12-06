import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ToastProvider } from '@/components/ui/toast';
import { DbProvider } from '@/data/hooks/db-context';
import { createTransaction, listTransactions, softDeleteTransaction } from '@/data/repos/transactions.repo';
import { createTestDb } from '@/data/test-utils';
import { todayISO } from '@/domain/periods';
import { useUiStore } from '@/stores/ui.store';
import { TransactionDialog } from './TransactionDialog';

function setup() {
  const db = createTestDb();
  const ui: ReactNode = (
    <DbProvider db={db}>
      <ToastProvider>
        <TransactionDialog />
      </ToastProvider>
    </DbProvider>
  );
  const view = render(ui);
  return { db, ...view };
}
const openAdd = async () => { act(() => useUiStore.getState().openAddTransaction()); await screen.findByLabelText('مبلغ'); };
const openEdit = async (t: Parameters<ReturnType<typeof useUiStore.getState>['openEditTransaction']>[0], amount?: string) => {
  act(() => useUiStore.getState().openEditTransaction(t));
  await screen.findByLabelText('مبلغ');
  if (amount !== undefined) await waitFor(() => expect(field('مبلغ').value).toBe(amount));
};
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const submit = (name = 'ثبت و بستن') => fireEvent.click(screen.getByRole('button', { name }));
const fillBasic = () => { type('مبلغ', '۱۲۰۰۰۰'); type('دلیل', 'خرید کتاب'); };
const rows = (db: ReturnType<typeof createTestDb>) => listTransactions(db);

beforeEach(() => useUiStore.setState({ txDialog: { open: false, editing: null } }));

describe('TransactionDialog — add', () => {
  it('saves a toman expense, closes and toasts', async () => {
    const { db } = setup();
    await openAdd();
    fillBasic();
    submit();
    await waitFor(async () => expect(await rows(db)).toHaveLength(1));
    const [t] = await rows(db);
    expect(t).toMatchObject({ type: 'expense', amount: 1200000, baseAmount: 1200000, currency: 'IRR', reason: 'خرید کتاب', date: todayISO() });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('ثبت شد')).toBeInTheDocument();
  });

  it.each([
    ['empty amount', { مبلغ: '' }, 'مبلغ'],
    ['zero amount', { مبلغ: '۰' }, 'مبلغ'],
    ['negative amount', { مبلغ: '-۵' }, 'مبلغ'],
    ['garbage amount', { مبلغ: '۱۲a' }, 'مبلغ'],
    ['blank reason', { دلیل: '   ' }, 'دلیل'],
  ])('%s → Persian error under the field and nothing saved', async (_n, over, errField) => {
    const { db } = setup();
    await openAdd();
    fillBasic();
    for (const [k, v] of Object.entries(over)) type(k, v);
    submit();
    await waitFor(() => expect(field(errField)).toHaveAttribute('aria-invalid', 'true'));
    expect(await rows(db)).toHaveLength(0);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('foreign currency without a rate is rejected; with a rate it stores the converted base', async () => {
    const { db } = setup();
    await openAdd();
    type('ارز', 'USD');
    type('مبلغ', '۵۰');
    type('دلیل', 'اشتراک');
    submit();
    await waitFor(() => expect(screen.getByText('نرخ تبدیل را وارد کنید')).toBeInTheDocument());
    expect(await rows(db)).toHaveLength(0);
    type('نرخ هر ۱ دلار آمریکا به تومان', '۹۵٬۰۰۰');
    expect(screen.getByText('≈ ۴٬۷۵۰٬۰۰۰ تومان')).toBeInTheDocument();
    submit();
    await waitFor(async () => expect(await rows(db)).toHaveLength(1));
    expect((await rows(db))[0]).toMatchObject({ currency: 'USD', amount: 5000, rate: 950000, baseAmount: 47500000 });
  });

  it('double click saves exactly one record', async () => {
    const { db } = setup();
    await openAdd();
    fillBasic();
    const btn = screen.getByRole('button', { name: 'ثبت و بستن' });
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.submit(btn.closest('form')!);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await rows(db)).toHaveLength(1);
  });

  it('future date shows a warning but still saves', async () => {
    const { db } = setup();
    await openAdd();
    fillBasic();
    type('تاریخ', '2999/01/01'); // not a valid Jalali year range → rejected
    fireEvent.blur(field('تاریخ'));
    expect(screen.getByText('تاریخ نامعتبر است')).toBeInTheDocument();
    type('تاریخ', '۱۴۹۹/۰۱/۰۱');
    fireEvent.blur(field('تاریخ'));
    expect(screen.getByText('این تراکنش برای تاریخ آینده ثبت می‌شود')).toBeInTheDocument();
    submit();
    await waitFor(async () => expect(await rows(db)).toHaveLength(1));
  });

  it('an invalid typed date blocks submit instead of saving the previous date', async () => {
    const { db } = setup();
    await openAdd();
    fillBasic();
    type('تاریخ', 'abc');
    fireEvent.blur(field('تاریخ'));
    submit();
    await new Promise((r) => setTimeout(r, 50));
    expect(await rows(db)).toHaveLength(0);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('duplicate → confirmation; cancel saves nothing, confirm saves', async () => {
    const { db } = setup();
    await createTransaction(db, { id: 'old', type: 'expense', amount: 1200000, currency: 'IRR', rate: null, reason: 'خرید کتاب', categoryId: 'cat-shopping', date: todayISO() });
    await openAdd();
    fillBasic();
    submit();
    const confirm = await screen.findByText(/تراکنش مشابهی/);
    expect(confirm).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'انصراف' }));
    await new Promise((r) => setTimeout(r, 30));
    expect(await rows(db)).toHaveLength(1);
    submit();
    await screen.findByText(/تراکنش مشابهی/);
    fireEvent.click(screen.getByRole('button', { name: 'ثبت کن' }));
    await waitFor(async () => expect(await rows(db)).toHaveLength(2));
  });

  it('a deleted look-alike is not a duplicate', async () => {
    const { db } = setup();
    await createTransaction(db, { id: 'old', type: 'expense', amount: 1200000, currency: 'IRR', rate: null, reason: 'خرید کتاب', categoryId: 'cat-shopping', date: todayISO() });
    await softDeleteTransaction(db, 'old');
    await openAdd();
    fillBasic();
    submit();
    await waitFor(async () => expect(await rows(db)).toHaveLength(1));
    expect(screen.queryByText(/تراکنش مشابهی/)).not.toBeInTheDocument();
  });

  it('storage failure shows the Persian message and keeps every field', async () => {
    const { db } = setup();
    await openAdd();
    fillBasic();
    vi.spyOn(db.transactions, 'add').mockRejectedValue(new DOMException('full', 'QuotaExceededError'));
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('فضای ذخیره‌سازی مرورگر پر است');
    expect(field('مبلغ').value).toBe('۱۲۰٬۰۰۰');
    expect(field('دلیل').value).toBe('خرید کتاب');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    vi.restoreAllMocks();
    submit(); // retry works (same id, nothing was written)
    await waitFor(async () => expect(await rows(db)).toHaveLength(1));
  });

  it('"ثبت و بعدی" clears amount/reason, keeps type, category, currency and date', async () => {
    const { db } = setup();
    await openAdd();
    fireEvent.click(screen.getByRole('radio', { name: 'درآمد' }));
    type('مبلغ', '۵۰۰۰۰۰۰');
    type('دلیل', 'حقوق');
    type('دسته', 'cat-freelance');
    submit('ثبت و بعدی');
    await waitFor(async () => expect(await rows(db)).toHaveLength(1));
    await waitFor(() => expect(field('مبلغ').value).toBe(''));
    expect(field('دلیل').value).toBe('');
    expect(field('دسته').value).toBe('cat-freelance');
    expect(screen.getByRole('radio', { name: 'درآمد' })).toHaveAttribute('aria-checked', 'true');
    type('مبلغ', '۱');
    type('دلیل', 'دومی');
    submit('ثبت و بستن');
    await waitFor(async () => expect(await rows(db)).toHaveLength(2)); // a NEW id was used
  });

  it('switching type swaps the category list', async () => {
    setup();
    await openAdd();
    expect(within(field('دسته') as unknown as HTMLElement).getByText('خوراک')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'درآمد' }));
    expect(within(field('دسته') as unknown as HTMLElement).queryByText('خوراک')).not.toBeInTheDocument();
    expect(within(field('دسته') as unknown as HTMLElement).getByText('حقوق')).toBeInTheDocument();
  });
});

describe('TransactionDialog — review fixes', () => {
  it('switching foreign currency never keeps the previous currency’s rate', async () => {
    const { db } = setup();
    await db.currencies.update('EUR', { lastRate: 1_100_000 });
    await openAdd();
    type('ارز', 'USD');
    type('نرخ هر ۱ دلار آمریکا به تومان', '۹۵٬۰۰۰');
    type('ارز', 'EUR');
    expect(field('نرخ هر ۱ یورو به تومان').value).toBe('۱۱۰٬۰۰۰'); // EUR's own last rate
    type('ارز', 'USD');
    expect(field('نرخ هر ۱ دلار آمریکا به تومان').value).toBe(''); // USD has no stored rate → empty, must be typed
  });

  it('a successful foreign save remembers the rate for the next entry', async () => {
    const { db } = setup();
    await openAdd();
    type('ارز', 'USD'); type('مبلغ', '۵۰'); type('دلیل', 'اشتراک'); type('نرخ هر ۱ دلار آمریکا به تومان', '۹۵٬۰۰۰');
    submit();
    await waitFor(async () => expect((await db.currencies.get('USD'))?.lastRate).toBe(950000));
  });

  it('the amount field has focus when the dialog opens', async () => {
    setup();
    await openAdd();
    await waitFor(() => expect(field('مبلغ')).toHaveFocus());
  });

  it('after «ثبت و بعدی» focus is back on the amount field', async () => {
    const { db } = setup();
    await openAdd();
    fillBasic();
    submit('ثبت و بعدی');
    await waitFor(async () => expect(await rows(db)).toHaveLength(1));
    await waitFor(() => expect(field('مبلغ')).toHaveFocus());
  });
});

describe('TransactionDialog — edit', () => {
  const usd = { id: 'u1', type: 'expense' as const, amount: 5000, currency: 'USD', rate: 950000, reason: 'اشتراک', categoryId: 'cat-bills', date: '2026-11-29' };

  it('shows the stored amount and the rate of that day (not the latest rate)', async () => {
    const { db } = setup();
    await db.currencies.update('USD', { lastRate: 1_000_000 });
    const t = await createTransaction(db, usd);
    await openEdit(t, '۵۰');
    expect(field('نرخ هر ۱ دلار آمریکا به تومان').value).toBe('۹۵٬۰۰۰');
    expect(field('ارز').value).toBe('USD');
  });

  it('changing only the reason keeps the frozen base amount and bumps rev', async () => {
    const { db } = setup();
    const t = await createTransaction(db, usd);
    await db.currencies.update('USD', { lastRate: 1_000_000 });
    await openEdit(t, '۵۰');
    type('دلیل', 'اشتراک جدید');
    submit('ذخیره تغییرات');
    await waitFor(async () => expect((await db.transactions.get('u1'))?.rev).toBe(2));
    expect(await db.transactions.get('u1')).toMatchObject({ reason: 'اشتراک جدید', baseAmount: 47500000, rate: 950000 });
  });

  it('changing the rate recomputes the base amount', async () => {
    const { db } = setup();
    const t = await createTransaction(db, usd);
    await openEdit(t, '۵۰');
    type('نرخ هر ۱ دلار آمریکا به تومان', '۱۰۰٬۰۰۰');
    submit('ذخیره تغییرات');
    await waitFor(async () => expect((await db.transactions.get('u1'))?.baseAmount).toBe(50000000));
  });

  it('saving without changes closes without touching the record', async () => {
    const { db } = setup();
    const t = await createTransaction(db, usd);
    await openEdit(t, '۵۰');
    submit('ذخیره تغییرات');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect((await db.transactions.get('u1'))?.rev).toBe(1);
  });

  it('an archived category of the edited transaction stays selectable', async () => {
    const { db } = setup();
    const t = await createTransaction(db, usd);
    const { removeCategory } = await import('@/data/repos/categories.repo');
    await removeCategory(db, 'cat-bills');
    await openEdit(t);
    await waitFor(() => expect(field('دسته').value).toBe('cat-bills'));
  });
});

describe('TransactionDialog — shortcut', () => {
  it('N opens the dialog outside inputs and not while typing', async () => {
    const { AppShortcuts } = await import('./TransactionDialog');
    const { db } = setup();
    render(<DbProvider db={db}><ToastProvider><AppShortcuts /><input aria-label="جست‌وجو" /></ToastProvider></DbProvider>);
    fireEvent.keyDown(screen.getByLabelText('جست‌وجو'), { key: 'n', code: 'KeyN' });
    expect(useUiStore.getState().txDialog.open).toBe(false);
    fireEvent.keyDown(document.body, { key: 'ن', code: 'KeyN' }); // Persian layout: same physical key
    expect(useUiStore.getState().txDialog.open).toBe(true);
  });
});

describe('TransactionDialog — closing with unsaved input', () => {
  const closeBtn = () => screen.getByRole('button', { name: (n) => n === 'بستن' });
  const discardPrompt = () => screen.queryByRole('dialog', { name: 'بستن بدون ذخیره؟' });

  it('an untouched add form closes at once, no question', async () => {
    setup();
    await openAdd();
    fireEvent.click(closeBtn());
    expect(useUiStore.getState().txDialog.open).toBe(false);
  });

  it('typed text → closing asks first; «ادامه» keeps everything typed', async () => {
    setup();
    await openAdd();
    fillBasic();
    fireEvent.click(closeBtn());
    expect(await screen.findByRole('dialog', { name: 'بستن بدون ذخیره؟' })).toBeInTheDocument();
    expect(useUiStore.getState().txDialog.open).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'ادامهٔ ویرایش' }));
    await waitFor(() => expect(discardPrompt()).not.toBeInTheDocument());
    expect(field('دلیل').value).toBe('خرید کتاب');
    expect(field('مبلغ').value).toBe('۱۲۰٬۰۰۰');
  });

  it('«دور بینداز» closes the form and writes nothing', async () => {
    const { db } = setup();
    await openAdd();
    fillBasic();
    fireEvent.click(closeBtn());
    fireEvent.click(await screen.findByRole('button', { name: 'دور بینداز' }));
    await waitFor(() => expect(useUiStore.getState().txDialog.open).toBe(false));
    expect(await rows(db)).toHaveLength(0);
  });

  it('Esc is guarded the same way', async () => {
    setup();
    await openAdd();
    fillBasic();
    fireEvent(screen.getByRole('dialog', { name: 'ثبت تراکنش' }), new Event('cancel', { cancelable: true }));
    expect(await screen.findByRole('dialog', { name: 'بستن بدون ذخیره؟' })).toBeInTheDocument();
  });

  it('after «ثبت و بعدی» the cleared form closes without asking', async () => {
    const { db } = setup();
    await openAdd();
    fillBasic();
    submit('ثبت و بعدی');
    await waitFor(async () => expect(await rows(db)).toHaveLength(1));
    await waitFor(() => expect(field('مبلغ').value).toBe(''));
    fireEvent.click(closeBtn());
    expect(useUiStore.getState().txDialog.open).toBe(false);
  });

  it('edit: untouched closes at once, a changed note asks', async () => {
    const { db } = setup();
    const t = await createTransaction(db, { id: 'e1', type: 'expense', amount: 500, currency: 'IRR', rate: null, reason: 'قدیمی', categoryId: 'cat-food', date: todayISO() });
    await openEdit(t, '۵۰');
    fireEvent.click(closeBtn());
    expect(useUiStore.getState().txDialog.open).toBe(false);
    await openEdit(t, '۵۰');
    type('یادداشت (اختیاری)', 'چیزی');
    fireEvent.click(closeBtn());
    expect(await screen.findByRole('dialog', { name: 'بستن بدون ذخیره؟' })).toBeInTheDocument();
  });

  it('a successful save closes without asking', async () => {
    setup();
    await openAdd();
    fillBasic();
    submit();
    await waitFor(() => expect(useUiStore.getState().txDialog.open).toBe(false));
    expect(discardPrompt()).not.toBeInTheDocument();
  });
});
