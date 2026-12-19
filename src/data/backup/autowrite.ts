/**
 * Automatic backup file (File System Access API — Chromium only).
 * The user picks a file once; after every change (debounced) the app rewrites it. The write goes through
 * the browser's own temp-file-then-replace stream, so a failure never leaves a half-written backup.
 * The file handle lives in its own small database, never in the financial data and never in a backup.
 */
import Dexie from 'dexie';
import type { PayToolsDB } from '../db';
import { toDataError } from '../errors';
import { getSettings, setSetting } from '../repos/settings.repo';
import { contentChecksum } from './restore';
import { backupFileName, readBackupData, serializeBackup } from './serialize';
import { APP_VERSION } from '@/lib/app-version';

export interface WritableLike { write(data: string): Promise<void>; close(): Promise<void> }
export interface HandleLike {
  name: string;
  createWritable(): Promise<WritableLike>;
  queryPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>;
}
export interface HandleStore {
  get(): Promise<HandleLike | null>;
  set(h: HandleLike): Promise<void>;
  clear(): Promise<void>;
}
export interface AutoWriteEnv {
  showSaveFilePicker?: (o: unknown) => Promise<HandleLike>;
  store: HandleStore;
}
export interface AutoWriteState {
  status: 'unsupported' | 'off' | 'on' | 'needs-permission' | 'error';
  fileName?: string;
  lastWriteAt?: string;
  message?: string;
}
export interface AutoWriter {
  getState(): AutoWriteState;
  subscribe(l: () => void): () => void;
  init(): Promise<void>;
  enable(): Promise<void>;
  disable(): Promise<void>;
  reauthorize(): Promise<void>;
  notifyChange(): void;
}

const MODE = { mode: 'readwrite' } as const;

export function createAutoWriter(
  db: PayToolsDB,
  env: AutoWriteEnv,
  { debounceMs = 5000, now = () => new Date() }: { debounceMs?: number; now?: () => Date } = {},
): AutoWriter {
  let state: AutoWriteState = { status: env.showSaveFilePicker ? 'off' : 'unsupported' };
  let handle: HandleLike | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writing = false;
  let again = false;
  let gen = 0; // bumped by enable/disable: a write that started before is stale and must end quietly
  let lastChecksum: string | null = null;
  const listeners = new Set<() => void>();
  const set = (s: AutoWriteState) => { state = s; listeners.forEach((l) => l()); };
  const withFile = (s: AutoWriteState): AutoWriteState => ({ ...s, ...(handle ? { fileName: handle.name } : {}) });

  const permitted = async (h: HandleLike | null, ask: boolean): Promise<boolean> => {
    if (!h) return false;
    try {
      if (!h.queryPermission) return true;
      if ((await h.queryPermission(MODE)) === 'granted') return true;
      return ask && h.requestPermission ? (await h.requestPermission(MODE)) === 'granted' : false;
    } catch {
      return false;
    }
  };

  async function writeNow(force: boolean): Promise<void> {
    if (!handle || state.status === 'off' || state.status === 'unsupported') return;
    if (writing) { again = true; return; }
    writing = true;
    const h = handle;
    const g = gen;
    try {
      if (!(await permitted(h, false))) return g === gen ? set(withFile({ status: 'needs-permission', ...(state.lastWriteAt ? { lastWriteAt: state.lastWriteAt } : {}) })) : undefined;
      const data = await readBackupData(db);
      const sum = await contentChecksum(data);
      if (g !== gen || (!force && sum === lastChecksum)) return;
      const stamp = now();
      const { text } = await serializeBackup(data, { now: stamp, appVersion: APP_VERSION });
      const w = await h.createWritable();
      try { await w.write(text); await w.close(); } catch (e) { try { await w.close(); } catch { /* already failed */ } throw e; }
      if (g !== gen) return; // turned off meanwhile: do not claim a backup the user no longer asked for
      lastChecksum = sum;
      await setSetting(db, 'lastBackupAt', stamp.toISOString());
      if (g === gen) set(withFile({ status: 'on', lastWriteAt: stamp.toISOString() }));
    } catch (e) {
      if (g !== gen) return;
      const m = toDataError(e).code === 'quota' || (e as { name?: string })?.name === 'QuotaExceededError' ? 'فضای دیسک پر است.' : 'ثبت در فایل ممکن نشد.';
      set(withFile({ status: 'error', message: `${m} داده‌های برنامه تغییری نکرد؛ با تغییر بعدی دوباره تلاش می‌شود.`, ...(state.lastWriteAt ? { lastWriteAt: state.lastWriteAt } : {}) }));
    } finally {
      writing = false;
      if (again) { again = false; schedule(); }
    }
  }

  function schedule(): void {
    clearTimeout(timer);
    timer = setTimeout(() => void writeNow(false), debounceMs);
  }

  return {
    getState: () => state,
    subscribe: (l) => { listeners.add(l); return () => listeners.delete(l); },
    async init() {
      if (!env.showSaveFilePicker) return;
      try { handle = await env.store.get(); } catch { handle = null; }
      if (!handle) return set({ status: 'off' });
      const lastBackupAt = (await getSettings(db)).lastBackupAt;
      set(withFile({ status: (await permitted(handle, false)) ? 'on' : 'needs-permission', ...(lastBackupAt ? { lastWriteAt: lastBackupAt } : {}) }));
    },
    async enable() {
      if (!env.showSaveFilePicker) return;
      try {
        const calendar = (await getSettings(db)).calendar;
        handle = await env.showSaveFilePicker({
          suggestedName: backupFileName(now(), calendar),
          types: [{ description: 'پشتیبان پی‌تولز', accept: { 'application/json': ['.json'] } }],
        });
      } catch (e) {
        handle = state.status === 'off' ? null : handle;
        if ((e as { name?: string })?.name === 'AbortError') return;
        return set(withFile({ status: state.status === 'unsupported' ? 'unsupported' : 'error', message: 'انتخاب فایل ممکن نشد.' }));
      }
      try { await env.store.set(handle); } catch { /* works for this session only */ }
      gen++;
      lastChecksum = null;
      set(withFile({ status: 'on' }));
      await writeNow(true);
    },
    async disable() {
      clearTimeout(timer);
      again = false;
      gen++;
      handle = null;
      lastChecksum = null;
      try { await env.store.clear(); } catch { /* nothing to forget */ }
      set({ status: 'off' });
    },
    async reauthorize() {
      if (await permitted(handle, true)) { set(withFile({ status: 'on' })); await writeNow(true); } else set(withFile({ status: 'needs-permission' }));
    },
    notifyChange() {
      if (state.status === 'on' || state.status === 'error') schedule();
    },
  };
}

/** The handle needs structured cloning, so it gets a tiny database of its own. */
export function dexieHandleStore(): HandleStore {
  const d = new Dexie('paytools-handles');
  d.version(1).stores({ handles: 'key' });
  const t = d.table<{ key: string; handle: HandleLike }, string>('handles');
  return {
    get: async () => (await t.get('backup'))?.handle ?? null,
    set: async (handle) => { await t.put({ key: 'backup', handle }); },
    clear: async () => { await t.delete('backup'); },
  };
}

export function browserAutoWriteEnv(): AutoWriteEnv {
  const w = typeof window === 'undefined' ? undefined : (window as unknown as { showSaveFilePicker?: AutoWriteEnv['showSaveFilePicker'] });
  return { ...(w?.showSaveFilePicker ? { showSaveFilePicker: (o) => w.showSaveFilePicker!(o) } : {}), store: dexieHandleStore() };
}
