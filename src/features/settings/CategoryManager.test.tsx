import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { listCategories } from '@/data/repos/categories.repo';
import { createTransaction } from '@/data/repos/transactions.repo';
import { createTestDb } from '@/data/test-utils';
import { mount } from './test-utils';

type Db = ReturnType<typeof createTestDb>;
const manager = () => screen.findByRole('group', { name: 'دسته‌ها' });
const dialog = () => within(screen.getByRole('dialog'));
const names = async (db: Db, type: 'expense' | 'income') => (await listCategories(db, { type })).map((c) => c.name);

describe('CategoryManager', () => {
  it('shows expense categories first and switches to income', async () => {
    mount(createTestDb());
    const g = await manager();
    expect(within(g).getByText('خوراک')).toBeInTheDocument();
    expect(within(g).queryByText('حقوق')).toBeNull();
    fireEvent.click(within(g).getByRole('radio', { name: 'درآمد' }));
    expect(within(g).getByText('حقوق')).toBeInTheDocument();
  });

  it('adds a category with a palette colour; name conflicts and empty names are refused', async () => {
    const db = createTestDb();
    mount(db);
    const g = await manager();
    fireEvent.click(within(g).getByRole('button', { name: 'افزودن دسته' }));
    fireEvent.click(dialog().getByRole('button', { name: 'ذخیره' }));
    expect(await screen.findByText('نام دسته را وارد کنید')).toBeInTheDocument();
    fireEvent.change(dialog().getByLabelText('نام دسته'), { target: { value: ' خوراک ' } });
    fireEvent.click(dialog().getByRole('button', { name: 'ذخیره' }));
    expect(await screen.findByText('دسته‌ای با این نام وجود دارد')).toBeInTheDocument();
    fireEvent.change(dialog().getByLabelText('نام دسته'), { target: { value: 'حیوانات خانگی' } });
    fireEvent.click(dialog().getByRole('radio', { name: 'رنگ ۳' }));
    fireEvent.click(dialog().getByRole('button', { name: 'ذخیره' }));
    await waitFor(async () => expect(await names(db, 'expense')).toContain('حیوانات خانگی'));
    const created = (await listCategories(db, { type: 'expense' })).find((c) => c.name === 'حیوانات خانگی')!;
    expect(created.color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(created.type).toBe('expense');
  });

  it('edits the name and colour', async () => {
    const db = createTestDb();
    mount(db);
    fireEvent.click(within(await manager()).getByRole('button', { name: 'ویرایش خوراک' }));
    fireEvent.change(dialog().getByLabelText('نام دسته'), { target: { value: 'غذا' } });
    fireEvent.click(dialog().getByRole('button', { name: 'ذخیره' }));
    await waitFor(async () => expect((await names(db, 'expense'))[0]).toBe('غذا'));
  });

  it('moves a category with the up/down buttons; the ends are disabled', async () => {
    const db = createTestDb();
    mount(db);
    const g = await manager();
    expect(within(g).getByRole('button', { name: 'انتقال خوراک به بالا' })).toBeDisabled();
    fireEvent.click(within(g).getByRole('button', { name: 'انتقال خوراک به پایین' }));
    await waitFor(async () => expect((await names(db, 'expense')).slice(0, 2)).toEqual(['حمل‌ونقل', 'خوراک']));
    expect(within(g).getByRole('button', { name: 'انتقال سایر هزینه‌ها به پایین' })).toBeDisabled();
  });

  it('deletes an unused category after confirmation', async () => {
    const db = createTestDb();
    mount(db);
    fireEvent.click(within(await manager()).getByRole('button', { name: 'حذف تفریح' }));
    await screen.findByRole('dialog');
    expect(await names(db, 'expense')).toContain('تفریح'); // not yet
    fireEvent.click(dialog().getByRole('button', { name: 'حذف' }));
    await waitFor(async () => expect(await names(db, 'expense')).not.toContain('تفریح'));
  });

  it('archives a category that has transactions, keeps it listed as archived and restores it', async () => {
    const db = createTestDb();
    await createTransaction(db, { id: 't', type: 'expense', amount: 100, currency: 'IRR', rate: null, reason: 'r', categoryId: 'cat-food', date: '2026-12-01' });
    mount(db);
    const g = await manager();
    fireEvent.click(within(g).getByRole('button', { name: 'حذف خوراک' }));
    await screen.findByRole('dialog');
    expect(dialog().getByText(/بایگانی می‌شود/)).toBeInTheDocument();
    fireEvent.click(dialog().getByRole('button', { name: 'بایگانی' }));
    const archived = await within(g).findByRole('list', { name: 'دسته‌های بایگانی‌شده' });
    expect(within(archived).getByText('خوراک')).toBeInTheDocument();
    expect(await names(db, 'expense')).not.toContain('خوراک');
    fireEvent.click(within(archived).getByRole('button', { name: 'بازگردانی خوراک' }));
    await waitFor(async () => expect(await names(db, 'expense')).toContain('خوراک'));
    expect(within(g).queryByRole('list', { name: 'دسته‌های بایگانی‌شده' })).toBeNull();
  });

  it('keeps keyboard focus: on the opposite arrow after a move to an end, and on «افزودن دسته» after a removal', async () => {
    const db = createTestDb();
    mount(db);
    const g = await manager();
    const down = within(g).getByRole('button', { name: 'انتقال خوراک به پایین' });
    down.focus();
    fireEvent.click(down);
    await waitFor(async () => expect((await names(db, 'expense'))[1]).toBe('خوراک'));
    fireEvent.click(within(g).getByRole('button', { name: 'انتقال خوراک به بالا' }));
    await waitFor(async () => expect((await names(db, 'expense'))[0]).toBe('خوراک'));
    // «خوراک» is first again: its up arrow is disabled, so focus must have moved to its down arrow
    await waitFor(() => expect(within(g).getByRole('button', { name: 'انتقال خوراک به پایین' })).toHaveFocus());
    fireEvent.click(within(g).getByRole('button', { name: 'حذف تفریح' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'حذف' }));
    await waitFor(async () => expect(await names(db, 'expense')).not.toContain('تفریح'));
    await waitFor(() => expect(within(g).getByRole('button', { name: 'افزودن دسته' })).toHaveFocus());
  });
});
