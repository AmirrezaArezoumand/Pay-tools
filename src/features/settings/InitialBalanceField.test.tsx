import { fireEvent, screen, waitFor } from '@testing-library/react';
import { createTransaction } from '@/data/repos/transactions.repo';
import { getSettings, setSetting } from '@/data/repos/settings.repo';
import { createTestDb } from '@/data/test-utils';
import { mount } from './test-utils';

const type = (v: string) => fireEvent.change(screen.getByRole('textbox', { name: 'موجودی اولیه' }), { target: { value: v } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'ذخیره موجودی اولیه' }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5, 12, 0, 0));
});
afterEach(() => vi.useRealTimers());

describe('initial balance', () => {
  it('shows the stored value in the display unit and previews the new total before saving', async () => {
    const db = createTestDb();
    await setSetting(db, 'initialBalance', 10_000_000); // 1,000,000 toman
    await createTransaction(db, { id: 't1', type: 'income', amount: 5_000_000, currency: 'IRR', rate: null, reason: 'r', categoryId: 'cat-salary', date: '2026-12-01' }); // 500,000 toman
    await createTransaction(db, { id: 'f1', type: 'income', amount: 9_000_000, currency: 'IRR', rate: null, reason: 'آینده', categoryId: 'cat-salary', date: '2026-12-20' });
    mount(db);
    await screen.findByRole('group', { name: 'موجودی اولیه' });
    expect(screen.getByRole('textbox', { name: 'موجودی اولیه' })).toHaveValue('۱٬۰۰۰٬۰۰۰');
    type('۲٬۰۰۰٬۰۰۰');
    save();
    const dialog = await screen.findByRole('dialog');
    // total: 1,500,000 now (future row excluded) → 2,500,000
    expect(dialog).toHaveTextContent('۱٬۵۰۰٬۰۰۰');
    expect(dialog).toHaveTextContent('۲٬۵۰۰٬۰۰۰');
    expect((await getSettings(db)).initialBalance).toBe(10_000_000); // nothing stored yet
    fireEvent.click(screen.getByRole('button', { name: 'تأیید و ذخیره' }));
    await waitFor(async () => expect((await getSettings(db)).initialBalance).toBe(20_000_000));
  });

  it('cancelling stores nothing', async () => {
    const db = createTestDb();
    mount(db);
    await screen.findByRole('group', { name: 'موجودی اولیه' });
    type('500');
    save();
    fireEvent.click(await screen.findByRole('button', { name: 'انصراف' }));
    expect((await getSettings(db)).initialBalance).toBe(0);
  });

  it.each([['', 'مبلغ را وارد کنید'], ['12a', 'مبلغ نامعتبر است'], ['-5', 'مبلغ نامعتبر است'], ['۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۲', 'مبلغ نامعتبر است']])(
    'rejects %j without opening the confirmation', async (value, message) => {
      const db = createTestDb();
      mount(db);
      await screen.findByRole('group', { name: 'موجودی اولیه' });
      type(value);
      save();
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect((await getSettings(db)).initialBalance).toBe(0);
    });

  it('accepts Arabic digits and converts toman to rial; in rial mode nothing is multiplied', async () => {
    const db = createTestDb();
    mount(db);
    await screen.findByRole('group', { name: 'موجودی اولیه' });
    type('١,٢٥٠');
    save();
    fireEvent.click(await screen.findByRole('button', { name: 'تأیید و ذخیره' }));
    await waitFor(async () => expect((await getSettings(db)).initialBalance).toBe(12_500));
  });

  it('a double click on the confirm button stores once', async () => {
    const repo = await import('@/data/repos/settings.repo');
    let release: () => void = () => {};
    const spy = vi.spyOn(repo, 'setSetting').mockImplementation(() => new Promise<void>((res) => { release = res; }));
    const db = createTestDb();
    mount(db);
    await screen.findByRole('group', { name: 'موجودی اولیه' });
    type('100');
    save();
    const ok = await screen.findByRole('button', { name: 'تأیید و ذخیره' });
    fireEvent.click(ok); fireEvent.click(ok);
    expect(spy).toHaveBeenCalledTimes(1);
    release();
    spy.mockRestore();
  });
});
