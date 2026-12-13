import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createTransaction } from '@/data/repos/transactions.repo';
import { createTestDb } from '@/data/test-utils';
import { mount } from './test-utils';

const manager = async () => screen.findByRole('group', { name: 'ارزها' });
const fill = (label: string, value: string) => fireEvent.change(within(screen.getByRole('dialog')).getByLabelText(label), { target: { value } });
const submit = () => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ذخیره' }));
const codes = async (db: ReturnType<typeof createTestDb>) => (await db.currencies.toArray()).map((c) => c.code).sort();

describe('CurrencyManager', () => {
  it('lists the currencies; the base currency has no edit or delete', async () => {
    mount(createTestDb());
    const g = await manager();
    expect(within(g).getByText('IRR')).toBeInTheDocument();
    expect(within(g).getByText('ارز پایه')).toBeInTheDocument();
    expect(within(g).queryByRole('button', { name: 'حذف IRR' })).toBeNull();
    expect(within(g).queryByRole('button', { name: 'ویرایش IRR' })).toBeNull();
    expect(within(g).getByRole('button', { name: 'ویرایش USD' })).toBeInTheDocument();
  });

  it('adds a currency', async () => {
    const db = createTestDb();
    mount(db);
    const g = await manager();
    fireEvent.click(within(g).getByRole('button', { name: 'افزودن ارز' }));
    fill('کد ارز', 'GBP'); fill('نام', 'پوند'); fill('نماد', '£'); fill('تعداد رقم اعشار', '2');
    submit();
    await waitFor(async () => expect(await codes(db)).toContain('GBP'));
    expect((await db.currencies.get('GBP'))).toMatchObject({ name: 'پوند', symbol: '£', decimals: 2, lastRate: null });
  });

  it.each([['usd1'], ['gb'], ['']])('rejects the code %j', async (code) => {
    const db = createTestDb();
    mount(db);
    fireEvent.click(within(await manager()).getByRole('button', { name: 'افزودن ارز' }));
    fill('کد ارز', code); fill('نام', 'x');
    submit();
    expect(await screen.findByText('کد ارز باید سه حرف بزرگ لاتین باشد')).toBeInTheDocument();
    expect(await codes(db)).toEqual(['EUR', 'IRR', 'USD']);
  });

  it('does not overwrite an existing code when adding', async () => {
    const db = createTestDb();
    mount(db);
    fireEvent.click(within(await manager()).getByRole('button', { name: 'افزودن ارز' }));
    fill('کد ارز', 'USD'); fill('نام', 'دلار جعلی');
    submit();
    expect(await screen.findByText('ارزی با این کد وجود دارد')).toBeInTheDocument();
    expect((await db.currencies.get('USD'))!.name).not.toBe('دلار جعلی');
  });

  it('edits name and symbol; the code is fixed', async () => {
    const db = createTestDb();
    mount(db);
    fireEvent.click(within(await manager()).getByRole('button', { name: 'ویرایش USD' }));
    expect(within(screen.getByRole('dialog')).getByLabelText('کد ارز')).toBeDisabled();
    fill('نام', 'دلار آمریکا');
    submit();
    await waitFor(async () => expect((await db.currencies.get('USD'))!.name).toBe('دلار آمریکا'));
  });

  it('refuses to change the decimals of a currency that has transactions, with the data layer\'s message', async () => {
    const db = createTestDb();
    await createTransaction(db, { id: 't', type: 'expense', amount: 500, currency: 'USD', rate: 950_000, reason: 'r', categoryId: 'cat-food', date: '2026-12-01' });
    mount(db);
    fireEvent.click(within(await manager()).getByRole('button', { name: 'ویرایش USD' }));
    fill('تعداد رقم اعشار', '3');
    submit();
    expect(await screen.findByText(/قابل تغییر نیست/)).toBeInTheDocument();
    expect((await db.currencies.get('USD'))!.decimals).toBe(2);
  });

  it('deletes an unused currency after confirmation, and refuses a used one', async () => {
    const db = createTestDb();
    await createTransaction(db, { id: 't', type: 'expense', amount: 500, currency: 'USD', rate: 950_000, reason: 'r', categoryId: 'cat-food', date: '2026-12-01' });
    mount(db);
    const g = await manager();
    fireEvent.click(within(g).getByRole('button', { name: 'حذف EUR' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'حذف' }));
    await waitFor(async () => expect(await codes(db)).toEqual(['IRR', 'USD']));
    fireEvent.click(within(g).getByRole('button', { name: 'حذف USD' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'حذف' }));
    expect(await screen.findByText(/حذف نمی‌شود/)).toBeInTheDocument();
    expect(await codes(db)).toEqual(['IRR', 'USD']);
  });
});
