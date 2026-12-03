import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ToastProvider } from '@/components/ui/toast';
import { DbProvider } from '@/data/hooks/db-context';
import { createTransaction } from '@/data/repos/transactions.repo';
import { createTestDb } from '@/data/test-utils';
import { addDays } from '@/domain/calendar-grid';
import { todayISO } from '@/domain/periods';
import { EMPTY_FILTER } from '@/lib/history-filter';
import { useUiStore } from '@/stores/ui.store';
import { HistoryPage } from './HistoryPage';

type Db = ReturnType<typeof createTestDb>;
const base = { type: 'expense' as const, currency: 'IRR', rate: null, categoryId: 'cat-food', date: '2026-11-25' };
let n = 0;
const add = (db: Db, o: Partial<Parameters<typeof createTransaction>[1]> & { reason: string; amount: number }) =>
  createTransaction(db, { id: `h${++n}`, ...base, ...o });

function mount(db: Db) {
  const view = render(<DbProvider db={db}><ToastProvider><HistoryPage /></ToastProvider></DbProvider>);
  return view;
}
beforeEach(() => useUiStore.setState({ txDialog: { open: false, editing: null }, historyFilter: EMPTY_FILTER, historyPage: 1 }));

describe('HistoryPage', () => {
  it('empty database → friendly empty state whose button opens the add dialog', async () => {
    mount(createTestDb());
    fireEvent.click(await screen.findByRole('button', { name: 'ثبت تراکنش' }));
    expect(useUiStore.getState().txDialog.open).toBe(true);
    expect(screen.getByText('هنوز تراکنشی ثبت نشده')).toBeInTheDocument();
  });

  it('lists rows with sign, foreign original amount and a «آینده» badge only for future dates', async () => {
    const db = createTestDb();
    await add(db, { reason: 'خرید کتاب', amount: 1200000 });
    await add(db, { reason: 'اشتراک', amount: 5000, currency: 'USD', rate: 950000, date: addDays(todayISO(), 3) });
    mount(db);
    const rows = await screen.findAllByRole('listitem');
    expect(rows).toHaveLength(2);
    const future = rows.find((r) => within(r).queryByText('اشتراک'))!;
    expect(within(future).getByText('آینده')).toBeInTheDocument();
    expect(within(future).getByText(/۵۰ USD/)).toBeInTheDocument();
    expect(within(future).getByText('−۴٬۷۵۰٬۰۰۰', { exact: false })).toBeInTheDocument();
    const past = rows.find((r) => within(r).queryByText('خرید کتاب'))!;
    expect(within(past).queryByText('آینده')).not.toBeInTheDocument();
    expect(within(past).getByText('−۱۲۰٬۰۰۰', { exact: false })).toBeInTheDocument();
  });

  it('search narrows the list; no match → message and «پاک‌کردن فیلترها» restores it', async () => {
    const db = createTestDb();
    await add(db, { reason: 'خرید كتاب', amount: 100000 });
    await add(db, { reason: 'نان', amount: 50000 });
    mount(db);
    await screen.findAllByRole('listitem');
    fireEvent.change(screen.getByLabelText('جست‌وجو'), { target: { value: 'کتاب' } });
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('جست‌وجو'), { target: { value: 'چیزی نیست' } });
    expect(screen.getByText('نتیجه‌ای پیدا نشد')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'پاک‌کردن فیلترها' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('shows totals of the filtered list', async () => {
    const db = createTestDb();
    await add(db, { reason: 'a', amount: 100000 });
    await add(db, { reason: 'b', amount: 300000, type: 'income', categoryId: 'cat-salary' });
    mount(db);
    await screen.findAllByRole('listitem');
    const totals = screen.getByRole('status', { name: 'جمع نتایج' });
    expect(totals).toHaveTextContent('۲ تراکنش');
    expect(totals).toHaveTextContent('۳۰٬۰۰۰');
    expect(totals).toHaveTextContent('۱۰٬۰۰۰');
    expect(totals).toHaveTextContent('۲۰٬۰۰۰');
  });

  it('pages of 50: 60 rows → 50 then 10, and changing a filter returns to page 1', async () => {
    const db = createTestDb();
    for (let i = 0; i < 60; i++) await add(db, { reason: `ردیف ${i}`, amount: 1000 + i });
    mount(db);
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(50));
    expect(screen.getByText('صفحه ۱ از ۲')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'صفحه بعد' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
    fireEvent.change(screen.getByLabelText('نوع'), { target: { value: 'expense' } });
    expect(screen.getByText('صفحه ۱ از ۲')).toBeInTheDocument();
  });

  it('edit opens the dialog for that transaction', async () => {
    const db = createTestDb();
    await add(db, { reason: 'ویرایش‌شونده', amount: 1000 });
    mount(db);
    fireEvent.click(await screen.findByRole('button', { name: 'ویرایش ویرایش‌شونده' }));
    expect(useUiStore.getState().txDialog.editing?.reason).toBe('ویرایش‌شونده');
  });
});

describe('HistoryPage — delete and undo', () => {
  async function setup(reasons: string[]) {
    const db = createTestDb();
    for (const r of reasons) await add(db, { reason: r, amount: 100000 });
    const view = mount(db);
    await screen.findAllByRole('listitem');
    return { db, ...view };
  }
  const del = (reason: string) => fireEvent.click(screen.getByRole('button', { name: `حذف ${reason}` }));

  it('cancel changes nothing', async () => {
    const { db } = await setup(['الف']);
    del('الف');
    expect(screen.getByText(/این تراکنش حذف شود/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'انصراف' }));
    expect((await db.transactions.toArray())[0]!.deleted).toBe(0);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('confirm soft-deletes, shows the toast, undo restores (rev 3)', async () => {
    const { db } = await setup(['الف']);
    del('الف');
    fireEvent.click(screen.getByRole('button', { name: 'حذف کن' }));
    await waitFor(() => expect(screen.queryAllByRole('listitem')).toHaveLength(0));
    const [row] = await db.transactions.toArray();
    expect(row!.deleted).toBe(1);
    fireEvent.click(await screen.findByRole('button', { name: 'برگردان' }));
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
    expect((await db.transactions.toArray())[0]).toMatchObject({ deleted: 0, rev: 3 });
  });

  it('two deletions → two toasts; each undo revives only its own record', async () => {
    const { db } = await setup(['الف', 'ب']);
    for (const r of ['الف', 'ب']) {
      del(r);
      fireEvent.click(screen.getByRole('button', { name: 'حذف کن' }));
      await waitFor(() => expect(screen.queryByText(r, { selector: 'p, span, div' })).not.toBeInTheDocument());
    }
    const undos = await screen.findAllByRole('button', { name: 'برگردان' });
    expect(undos).toHaveLength(2);
    fireEvent.click(undos[0]!);
    await waitFor(async () => expect((await db.transactions.toArray()).filter((t) => t.deleted === 0)).toHaveLength(1));
    expect((await db.transactions.toArray()).filter((t) => t.deleted === 0)[0]!.reason).toBe('الف');
  });

  it('undo still works after leaving the page', async () => {
    const db = createTestDb();
    await add(db, { reason: 'الف', amount: 100000 });
    const Harness = () => {
      const [onPage, setOnPage] = useState(true);
      return (
        <>
          <button onClick={() => setOnPage(false)}>برو به صفحه دیگر</button>
          {onPage ? <HistoryPage /> : <p>صفحه دیگر</p>}
        </>
      );
    };
    render(<DbProvider db={db}><ToastProvider><Harness /></ToastProvider></DbProvider>);
    await screen.findAllByRole('listitem');
    del('الف');
    fireEvent.click(screen.getByRole('button', { name: 'حذف کن' }));
    const undo = await screen.findByRole('button', { name: 'برگردان' });
    fireEvent.click(screen.getByRole('button', { name: 'برو به صفحه دیگر' }));
    expect(screen.getByText('صفحه دیگر')).toBeInTheDocument();
    fireEvent.click(undo);
    await waitFor(async () => expect((await db.transactions.toArray())[0]!.deleted).toBe(0));
  });

  it('a failing undo (record gone) shows a Persian error toast', async () => {
    const { db } = await setup(['الف']);
    del('الف');
    fireEvent.click(screen.getByRole('button', { name: 'حذف کن' }));
    const undo = await screen.findByRole('button', { name: 'برگردان' });
    await db.transactions.clear();
    fireEvent.click(undo);
    expect(await screen.findByText(/برگردانده نشد/)).toBeInTheDocument();
  });
});
