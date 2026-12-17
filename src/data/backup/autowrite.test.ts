import { createTestDb } from '../test-utils';
import { createTransaction } from '../repos/transactions.repo';
import { getSettings } from '../repos/settings.repo';
import { parseBackup } from './validate';
import { createAutoWriter, type HandleLike, type HandleStore } from './autowrite';

const tx = (id: string) => ({ id, type: 'expense' as const, reason: id, categoryId: 'cat-food', date: '2026-11-29', amount: 100, currency: 'IRR', rate: null });

function fakeHandle(over: Partial<HandleLike> = {}) {
  const writes: string[] = [];
  const handle: HandleLike = {
    name: 'my-backup.json',
    createWritable: async () => ({ write: async (d) => { writes.push(d); }, close: async () => {} }),
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
    ...over,
  };
  return { handle, writes };
}
function memoryStore(initial: HandleLike | null = null): HandleStore & { current: HandleLike | null } {
  const s = { current: initial, get: async () => s.current, set: async (h: HandleLike) => { s.current = h; }, clear: async () => { s.current = null; } };
  return s;
}
const env = (handle: HandleLike, store = memoryStore()) => ({ showSaveFilePicker: vi.fn(async () => handle), store });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const D = 40; // debounce used in tests (real timers: fake timers and fake-indexeddb do not mix reliably)

it('reports unsupported when the browser has no file picker', async () => {
  const w = createAutoWriter(createTestDb(), { store: memoryStore() });
  await w.init();
  expect(w.getState().status).toBe('unsupported');
});

it('enable: asks once for a file, writes a valid backup immediately, remembers the handle and the backup time', async () => {
  const db = createTestDb();
  await createTransaction(db, tx('a'));
  const { handle, writes } = fakeHandle();
  const e = env(handle);
  const w = createAutoWriter(db, e);
  await w.init();
  expect(w.getState().status).toBe('off');
  await w.enable();
  expect(e.showSaveFilePicker).toHaveBeenCalledTimes(1);
  expect(w.getState()).toMatchObject({ status: 'on', fileName: 'my-backup.json' });
  const parsed = await parseBackup(writes[0]!);
  expect(parsed.ok && parsed.summary.transactions).toBe(1);
  expect(e.store.current).toBe(handle);
  expect((await getSettings(db)).lastBackupAt).not.toBeNull();
});

it('cancelling the picker is not an error and writes nothing', async () => {
  const w = createAutoWriter(createTestDb(), { showSaveFilePicker: async () => { throw new DOMException('x', 'AbortError'); }, store: memoryStore() });
  await w.init();
  await w.enable();
  expect(w.getState()).toEqual({ status: 'off' });
});

it('coalesces a burst of changes into one write after the debounce', async () => {
  const db = createTestDb();
  const { handle, writes } = fakeHandle();
  const w = createAutoWriter(db, env(handle), { debounceMs: D });
  await w.init();
  await w.enable();
  writes.length = 0;
  await createTransaction(db, tx('a'));
  w.notifyChange(); w.notifyChange(); w.notifyChange();
  await sleep(D / 2);
  expect(writes).toHaveLength(0);
  await vi.waitFor(() => expect(writes).toHaveLength(1));
  await sleep(D * 3);
  expect(writes).toHaveLength(1); // one write for the whole burst
});

it('does not write again when nothing changed, and its own lastBackupAt update does not trigger a loop', async () => {
  const db = createTestDb();
  const { handle, writes } = fakeHandle();
  const w = createAutoWriter(db, env(handle), { debounceMs: D });
  await w.init();
  await w.enable();
  expect(writes).toHaveLength(1);
  w.notifyChange(); // e.g. the lastBackupAt setting it just wrote
  await sleep(D * 4);
  expect(writes).toHaveLength(1);
});

it('a failed write leaves the data alone, shows a message, and the next change retries', async () => {
  const db = createTestDb();
  await createTransaction(db, tx('a'));
  let fail = false;
  const { handle, writes } = fakeHandle({
    createWritable: async () => { if (fail) throw new DOMException('disk full', 'QuotaExceededError'); return { write: async (d: string) => { writes.push(d); }, close: async () => {} }; },
  });
  const w = createAutoWriter(db, env(handle), { debounceMs: D });
  await w.init();
  await w.enable();
  fail = true;
  await createTransaction(db, tx('b'));
  w.notifyChange();
  await vi.waitFor(() => expect(w.getState().status).toBe('error'));
  expect(w.getState().status).toBe('error');
  expect(w.getState().message).toMatch(/[؀-ۿ]/);
  expect(await db.transactions.count()).toBe(2);
  fail = false;
  await createTransaction(db, tx('c'));
  w.notifyChange();
  await vi.waitFor(() => expect(w.getState().status).toBe('on'));
  expect(w.getState().status).toBe('on');
  const last = await parseBackup(writes[writes.length - 1]!);
  expect(last.ok && last.summary.transactions).toBe(3);
});

it('revoked permission: no write, asks to re-authorize; denial keeps asking, grant resumes and writes', async () => {
  const db = createTestDb();
  const { handle, writes } = fakeHandle();
  const w = createAutoWriter(db, env(handle), { debounceMs: D });
  await w.init();
  await w.enable();
  writes.length = 0;
  handle.queryPermission = async () => 'prompt';
  handle.requestPermission = async () => 'denied';
  await createTransaction(db, tx('a'));
  w.notifyChange();
  await vi.waitFor(() => expect(w.getState().status).toBe('needs-permission'));
  expect(writes).toHaveLength(0);
  await w.reauthorize();
  expect(w.getState().status).toBe('needs-permission');
  handle.requestPermission = async () => { handle.queryPermission = async () => 'granted'; return 'granted'; };
  await w.reauthorize();
  expect(w.getState().status).toBe('on');
  expect(writes).toHaveLength(1);
});

it('init resumes a stored handle (granted → on, not granted → needs-permission) without writing', async () => {
  const a = fakeHandle();
  const w1 = createAutoWriter(createTestDb(), { showSaveFilePicker: async () => a.handle, store: memoryStore(a.handle) });
  await w1.init();
  expect(w1.getState().status).toBe('on');
  expect(a.writes).toHaveLength(0);
  const b = fakeHandle({ queryPermission: async () => 'prompt' });
  const w2 = createAutoWriter(createTestDb(), { showSaveFilePicker: async () => b.handle, store: memoryStore(b.handle) });
  await w2.init();
  expect(w2.getState().status).toBe('needs-permission');
});

it('disable forgets the file and stops writing', async () => {
  const db = createTestDb();
  const { handle, writes } = fakeHandle();
  const e = env(handle);
  const w = createAutoWriter(db, e, { debounceMs: D });
  await w.init();
  await w.enable();
  writes.length = 0;
  await createTransaction(db, tx('a'));
  w.notifyChange();
  await w.disable();
  await sleep(D * 4);
  expect(writes).toHaveLength(0);
  expect(e.store.current).toBeNull();
  expect(w.getState().status).toBe('off');
});

it('a handle that cannot be remembered does not break the current session', async () => {
  const { handle, writes } = fakeHandle();
  const store = memoryStore();
  store.set = async () => { throw new Error('DataCloneError'); };
  const w = createAutoWriter(createTestDb(), env(handle, store));
  await w.init();
  await w.enable();
  expect(w.getState().status).toBe('on');
  expect(writes).toHaveLength(1);
});

it('turning it off while a write is in flight ends in “off”, never “error”, and does not claim a new backup', async () => {
  const db = createTestDb();
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  let gated = false;
  let started!: () => void;
  const startedP = new Promise<void>((r) => { started = r; });
  const { handle } = fakeHandle({
    createWritable: async () => { if (gated) { started(); await gate; } return { write: async () => {}, close: async () => {} }; },
  });
  const w = createAutoWriter(db, env(handle), { debounceMs: 5 });
  await w.init();
  await w.enable();
  const before = (await getSettings(db)).lastBackupAt;
  gated = true;
  await createTransaction(db, tx('a'));
  w.notifyChange();
  await startedP;
  await w.disable();
  release();
  await sleep(D * 3);
  expect(w.getState()).toEqual({ status: 'off' });
  expect((await getSettings(db)).lastBackupAt).toBe(before);
});
