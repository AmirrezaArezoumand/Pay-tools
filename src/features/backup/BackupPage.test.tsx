import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createTestDb } from '@/data/test-utils';
import { createTransaction } from '@/data/repos/transactions.repo';
import { readBackupData, serializeBackup } from '@/data/backup/serialize';
import { parseBackup } from '@/data/backup/validate';
import { createSnapshot, listSnapshots } from '@/data/backup/restore';
import { getSettings } from '@/data/repos/settings.repo';
import { mount, type Db } from './test-utils';

const tx = (id: string, amount: number) => ({ id, type: 'expense' as const, reason: `خرید ${id}`, categoryId: 'cat-food', date: '2026-11-29', amount, currency: 'IRR', rate: null });
const T = { timeout: 4000 };

async function backupText(setup: (db: Db) => Promise<void>) {
  const other = createTestDb();
  await setup(other);
  return (await serializeBackup(await readBackupData(other), { now: new Date('2026-12-10T08:00:00Z'), appVersion: '1.0.0' })).text;
}
const pickFile = (text: string, name = 'backup.json') => {
  const input = screen.getByLabelText('انتخاب فایل پشتیبان') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File([text], name, { type: 'application/json' })] } });
};

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('export', () => {
  it('downloads a valid backup file, names it by date, records lastBackupAt and warns that it is not encrypted', async () => {
    const db = createTestDb();
    await createTransaction(db, tx('a', 1000));
    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob) => { blob = b; return 'blob:x'; });
    URL.revokeObjectURL = vi.fn();
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download); });
    mount(db);
    expect(screen.getByText(/رمزنگاری نمی‌شود/)).toBeTruthy();
    expect(screen.getByText('هنوز پشتیبان نگرفته‌اید')).toBeTruthy();
    const dl = screen.getByRole('button', { name: 'دانلود فایل پشتیبان' }) as HTMLButtonElement;
    await waitFor(() => expect(dl.disabled).toBe(false), T); // settings loaded
    fireEvent.click(dl);
    await waitFor(async () => expect((await getSettings(db)).lastBackupAt).not.toBeNull(), T);
    expect(names[0]).toMatch(/^paytools-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const parsed = await parseBackup(await blob!.text());
    expect(parsed.ok && parsed.summary.transactions).toBe(1);
    await waitFor(() => expect(screen.queryByText('هنوز پشتیبان نگرفته‌اید')).toBeNull(), T);
  });
});

describe('restore from a file', () => {
  it('shows a preview against the current data, changes nothing until confirmed, then replaces everything', async () => {
    const db = createTestDb();
    await createTransaction(db, tx('mine', 500));
    const text = await backupText(async (o) => { await createTransaction(o, tx('x1', 1)); await createTransaction(o, tx('x2', 2)); });
    mount(db);
    pickFile(text);
    const dlg = await screen.findByRole('dialog', undefined, T);
    expect(within(dlg).getByText('پیش‌نمایش بازیابی')).toBeTruthy();
    expect(within(dlg).getByText(/همهٔ داده‌های فعلی جایگزین می‌شود/)).toBeTruthy();
    expect(within(dlg).getByTestId('preview-file-transactions').textContent).toBe('۲');
    await waitFor(() => expect(within(dlg).getByTestId('preview-current-transactions').textContent).toBe('۱'), T);
    expect((await db.transactions.toArray()).map((t) => t.id)).toEqual(['mine']);

    fireEvent.click(within(dlg).getByRole('button', { name: 'جایگزین کردن داده‌ها' }));
    await waitFor(async () => expect((await db.transactions.toArray()).map((t) => t.id).sort()).toEqual(['x1', 'x2']), T);
    expect((await listSnapshots(db))[0]?.reason).toBe('before-restore');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), T);
    expect(await screen.findByText('بازیابی انجام شد', undefined, T)).toBeTruthy();
  });

  it('cancelling changes nothing and creates no snapshot', async () => {
    const db = createTestDb();
    await createTransaction(db, tx('mine', 500));
    mount(db);
    pickFile(await backupText(async (o) => { await createTransaction(o, tx('x1', 1)); }));
    const dlg = await screen.findByRole('dialog', undefined, T);
    fireEvent.click(within(dlg).getByRole('button', { name: 'انصراف' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), T);
    expect((await db.transactions.toArray()).map((t) => t.id)).toEqual(['mine']);
    expect(await db.snapshots.count()).toBe(0);
  });

  it('a double click on the confirm button restores once (one safety snapshot)', async () => {
    const db = createTestDb();
    const add = vi.spyOn(db.snapshots, 'add');
    mount(db);
    pickFile(await backupText(async (o) => { await createTransaction(o, tx('x1', 1)); }));
    const btn = within(await screen.findByRole('dialog', undefined, T)).getByRole('button', { name: 'جایگزین کردن داده‌ها' });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(async () => expect(await db.transactions.count()).toBe(1), T);
    expect(add).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['tampered', async () => (await backupText(async (o) => { await createTransaction(o, tx('x1', 1)); })).replace('خرید x1', 'خرید yy'), /خراب یا دست‌کاری/],
    ['not JSON', async () => '{"format":"paytools-backup"', /خالی، ناقص یا خراب/],
    ['another file', async () => '{"hello":1}', /پشتیبان پی‌تولز نیست/],
    ['from a newer version', async () => (await backupText(async () => {})).replace('"schemaVersion": 1', '"schemaVersion": 9'), /نسخه جدیدتر برنامه/],
  ])('a %s file is refused with a clear message and nothing changes', async (_n, make, message) => {
    const db = createTestDb();
    await createTransaction(db, tx('mine', 500));
    mount(db);
    pickFile(await make());
    const alert = await screen.findByRole('alert', undefined, T);
    expect(alert.textContent).toMatch(message);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await db.transactions.toArray()).map((t) => t.id)).toEqual(['mine']);
    expect(await db.snapshots.count()).toBe(0);
  });

  it('a file over 25 MB is refused without being read', async () => {
    const db = createTestDb();
    mount(db);
    const big = new File(['x'], 'big.json');
    Object.defineProperty(big, 'size', { value: 26 * 1024 * 1024 });
    const text = vi.spyOn(big, 'text');
    fireEvent.change(screen.getByLabelText('انتخاب فایل پشتیبان'), { target: { files: [big] } });
    expect((await screen.findByRole('alert', undefined, T)).textContent).toMatch(/۲۵ مگابایت/);
    expect(text).not.toHaveBeenCalled();
  });

  it('a failing replacement keeps the data and says so', async () => {
    const db = createTestDb();
    await createTransaction(db, tx('mine', 500));
    mount(db);
    pickFile(await backupText(async (o) => { await createTransaction(o, tx('x1', 1)); }));
    vi.spyOn(db.budgets, 'bulkAdd').mockRejectedValue(new Error('boom'));
    fireEvent.click(within(await screen.findByRole('dialog', undefined, T)).getByRole('button', { name: 'جایگزین کردن داده‌ها' }));
    expect((await screen.findByRole('alert', undefined, T)).textContent).toMatch(/داده‌ای تغییر نکرد/);
    expect((await db.transactions.toArray()).map((t) => t.id)).toEqual(['mine']);
  });
});

describe('snapshots', () => {
  it('creates a manual snapshot, restores it through the same preview, and deletes only after confirmation', async () => {
    const db = createTestDb();
    await createTransaction(db, tx('old', 1));
    mount(db);
    fireEvent.click(screen.getByRole('button', { name: 'ساخت نسخهٔ ایمنی' }));
    await waitFor(async () => expect(await db.snapshots.count()).toBe(1), T);
    await createTransaction(db, tx('new', 2));

    fireEvent.click(await screen.findByRole('button', { name: /^بازیابی نسخهٔ/ }, T));
    const dlg = await screen.findByRole('dialog', undefined, T);
    expect(within(dlg).getByTestId('preview-file-transactions').textContent).toBe('۱');
    fireEvent.click(within(dlg).getByRole('button', { name: 'جایگزین کردن داده‌ها' }));
    await waitFor(async () => expect((await db.transactions.toArray()).map((t) => t.id)).toEqual(['old']), T);

    const del = await screen.findAllByRole('button', { name: /^حذف نسخهٔ/ }, T);
    fireEvent.click(del[0]!);
    const confirm = await screen.findByRole('dialog', undefined, T);
    expect(await db.snapshots.count()).toBe(2); // manual + before-restore: nothing removed yet
    fireEvent.click(within(confirm).getByRole('button', { name: 'حذف' }));
    await waitFor(async () => expect(await db.snapshots.count()).toBe(1), T);
  });

  it('says honestly that snapshots live in this browser', async () => {
    mount(createTestDb());
    expect(screen.getByText(/با پاک شدن داده‌های مرورگر از بین می‌روند/)).toBeTruthy();
    await createSnapshot(createTestDb(), 'manual', new Date());
  });
});

describe('wipe all data', () => {
  it('needs the word «حذف» typed, then snapshots and returns to the first-run state', async () => {
    const db = createTestDb();
    await createTransaction(db, tx('a', 1));
    mount(db);
    fireEvent.click(screen.getByRole('button', { name: 'حذف همهٔ داده‌ها…' }));
    const dlg = await screen.findByRole('dialog', undefined, T);
    const go = within(dlg).getByRole('button', { name: 'حذف همه' }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    fireEvent.change(within(dlg).getByRole('textbox'), { target: { value: 'حذ' } });
    expect(go.disabled).toBe(true);
    fireEvent.change(within(dlg).getByRole('textbox'), { target: { value: ' حذف ' } });
    expect(go.disabled).toBe(false);
    fireEvent.click(go);
    await waitFor(async () => expect(await db.transactions.count()).toBe(0), T);
    expect((await listSnapshots(db))[0]?.reason).toBe('before-restore');
  });

  it('closing the dialog deletes nothing', async () => {
    const db = createTestDb();
    await createTransaction(db, tx('a', 1));
    mount(db);
    fireEvent.click(screen.getByRole('button', { name: 'حذف همهٔ داده‌ها…' }));
    fireEvent.click(within(await screen.findByRole('dialog', undefined, T)).getByRole('button', { name: 'انصراف' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), T);
    expect(await db.transactions.count()).toBe(1);
  });
});

describe('storage status', () => {
  it('states the honest limits', async () => {
    mount(createTestDb());
    expect(await screen.findByText(/فقط فایل پشتیبان بیرونی/, undefined, T)).toBeTruthy();
  });
});
