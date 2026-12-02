/**
 * Honest limits: even when persistence is "granted" the browser or the user can still clear this data
 * (clearing site data, a full disk, private mode). Only an exported backup file is a real safety net.
 */
export type PersistenceResult = 'granted' | 'denied' | 'unsupported';
export interface StorageStatus { persisted: boolean | null; usage: number | null; quota: number | null }

export async function requestPersistence(): Promise<PersistenceResult> {
  const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
  if (!storage || typeof storage.persist !== 'function') return 'unsupported';
  try {
    return (await storage.persist()) ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export async function getStorageStatus(): Promise<StorageStatus> {
  const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
  if (!storage) return { persisted: null, usage: null, quota: null };
  let persisted: boolean | null = null;
  try { persisted = typeof storage.persisted === 'function' ? await storage.persisted() : null; } catch { /* keep null */ }
  try {
    const est = await storage.estimate();
    return { persisted, usage: est.usage ?? null, quota: est.quota ?? null };
  } catch {
    return { persisted, usage: null, quota: null };
  }
}
