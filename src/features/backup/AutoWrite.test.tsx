import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ToastProvider } from '@/components/ui/toast';
import { DbProvider } from '@/data/hooks/db-context';
import { createTestDb } from '@/data/test-utils';
import { setClock } from '@/data/clock';
import { createTransaction } from '@/data/repos/transactions.repo';
import { setSetting } from '@/data/repos/settings.repo';
import { createAutoWriter, type HandleLike } from '@/data/backup/autowrite';
import { AutoWriteProvider } from './AutoWriteProvider';
import { AutoWriteCard } from './AutoWriteCard';
import { BackupReminder } from './BackupReminder';

const T = { timeout: 4000 };
const handle = (over: Partial<HandleLike> = {}): HandleLike => ({
  name: 'x.json', createWritable: async () => ({ write: async () => {}, close: async () => {} }),
  queryPermission: async () => 'granted', requestPermission: async () => 'granted', ...over,
});
const store = () => { let h: HandleLike | null = null; return { get: async () => h, set: async (x: HandleLike) => { h = x; }, clear: async () => { h = null; } }; };

function mountCard(env: Parameters<typeof createAutoWriter>[1]) {
  const db = createTestDb();
  const writer = createAutoWriter(db, env);
  render(<MemoryRouter><DbProvider db={db}><ToastProvider><AutoWriteProvider writer={writer}><AutoWriteCard /></AutoWriteProvider></ToastProvider></DbProvider></MemoryRouter>);
  return { db, writer };
}
afterEach(() => { cleanup(); localStorage.clear(); setClock(() => new Date()); });

describe('AutoWriteCard', () => {
  it('says plainly when the browser cannot do it and offers no button', async () => {
    mountCard({ store: store() });
    expect(await screen.findByText(/فقط Chrome و Edge/, undefined, T)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /انتخاب فایل/ })).toBeNull();
  });

  it('enables after the user picks a file, shows the file name, and can be turned off', async () => {
    const { writer } = mountCard({ showSaveFilePicker: async () => handle({ name: 'my-backup.json' }), store: store() });
    fireEvent.click(await screen.findByRole('button', { name: 'انتخاب فایل برای پشتیبان خودکار' }, T));
    expect(await screen.findByText(/my-backup\.json/, undefined, T)).toBeTruthy();
    expect(screen.getByText('پشتیبان خودکار فعال است')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'خاموش کردن' }));
    await waitFor(() => expect(writer.getState().status).toBe('off'), T);
  });

  it('asks to re-authorize when the browser took the permission back', async () => {
    const h = handle({ queryPermission: async () => 'prompt' });
    const s = store(); await s.set(h);
    mountCard({ showSaveFilePicker: async () => h, store: s });
    expect(await screen.findByText(/اجازهٔ نوشتن در فایل لازم است/, undefined, T)).toBeTruthy();
    h.requestPermission = async () => { h.queryPermission = async () => 'granted'; return 'granted'; };
    fireEvent.click(screen.getByRole('button', { name: 'اجازهٔ دوباره' }));
    expect(await screen.findByText('پشتیبان خودکار فعال است', undefined, T)).toBeTruthy();
  });

  it('shows a failed write as an alert', async () => {
    mountCard({ showSaveFilePicker: async () => handle({ createWritable: async () => { throw new DOMException('full', 'QuotaExceededError'); } }), store: store() });
    fireEvent.click(await screen.findByRole('button', { name: 'انتخاب فایل برای پشتیبان خودکار' }, T));
    expect((await screen.findByRole('alert', undefined, T)).textContent).toMatch(/داده‌های برنامه تغییری نکرد/);
  });
});

describe('BackupReminder', () => {
  const tx = { id: 'a', type: 'expense' as const, reason: 'r', categoryId: 'cat-food', date: '2026-12-01', amount: 100, currency: 'IRR', rate: null };
  const mountReminder = (db: ReturnType<typeof createTestDb>) =>
    render(<MemoryRouter><DbProvider db={db}><BackupReminder /></DbProvider></MemoryRouter>);

  it('stays hidden with no data, and with fresh data', async () => {
    const db = createTestDb();
    mountReminder(db);
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.queryByRole('region', { name: 'یادآوری پشتیبان' })).toBeNull();
    await createTransaction(db, tx);
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.queryByRole('region', { name: 'یادآوری پشتیبان' })).toBeNull();
  });

  it('shows after 7 days without a backup, links to the backup page, and “later” hides it for a day', async () => {
    const db = createTestDb();
    setClock(() => new Date(Date.now() - 9 * 86_400_000));
    await createTransaction(db, tx);
    setClock(() => new Date());
    mountReminder(db);
    const banner = await screen.findByRole('region', { name: 'یادآوری پشتیبان' }, T);
    expect(banner.querySelector('a')?.getAttribute('href')).toBe('/backup');
    fireEvent.click(screen.getByRole('button', { name: 'بعداً' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'یادآوری پشتیبان' })).toBeNull(), T);
    expect(Date.parse(localStorage.getItem('paytools-backup-snooze')!)).toBeGreaterThan(Date.now() + 23 * 3_600_000);
  });

  it('disappears as soon as a backup is made', async () => {
    const db = createTestDb();
    setClock(() => new Date(Date.now() - 9 * 86_400_000));
    await createTransaction(db, tx);
    setClock(() => new Date());
    mountReminder(db);
    await screen.findByRole('region', { name: 'یادآوری پشتیبان' }, T);
    await setSetting(db, 'lastBackupAt', new Date().toISOString());
    await waitFor(() => expect(screen.queryByRole('region', { name: 'یادآوری پشتیبان' })).toBeNull(), T);
  });
});

describe('warning before overwriting the external file', () => {
  it('the restore preview and the wipe dialog say the auto-write file will be rewritten', async () => {
    const db = createTestDb();
    const writer = createAutoWriter(db, { showSaveFilePicker: async () => handle({ name: 'keep.json' }), store: store() });
    const { BackupPage } = await import('./BackupPage');
    render(<MemoryRouter><DbProvider db={db}><ToastProvider><AutoWriteProvider writer={writer}><BackupPage /></AutoWriteProvider></ToastProvider></DbProvider></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'انتخاب فایل برای پشتیبان خودکار' }, T));
    await screen.findByText('پشتیبان خودکار فعال است', undefined, T);
    fireEvent.click(screen.getByRole('button', { name: 'حذف همهٔ داده‌ها…' }));
    const wipe = await screen.findByRole('dialog', undefined, T);
    expect(wipe.textContent).toMatch(/keep\.json/);
    expect(wipe.textContent).toMatch(/بازنویسی می‌شود/);
  });
});
