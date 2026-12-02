import { getStorageStatus, requestPersistence } from './persistence';

const setStorage = (v: unknown) => Object.defineProperty(navigator, 'storage', { value: v, configurable: true });
afterEach(() => setStorage(undefined));

describe('persistence', () => {
  it('granted / denied', async () => {
    setStorage({ persist: async () => true });
    expect(await requestPersistence()).toBe('granted');
    setStorage({ persist: async () => false });
    expect(await requestPersistence()).toBe('denied');
  });
  it('unsupported without navigator.storage or persist()', async () => {
    setStorage(undefined);
    expect(await requestPersistence()).toBe('unsupported');
    expect(await getStorageStatus()).toEqual({ persisted: null, usage: null, quota: null });
  });
  it('a throwing persist() counts as denied', async () => {
    setStorage({ persist: async () => { throw new Error('x'); } });
    expect(await requestPersistence()).toBe('denied');
  });
  it('status reports persisted, usage and quota', async () => {
    setStorage({ persisted: async () => true, estimate: async () => ({ usage: 1024, quota: 1e9 }) });
    expect(await getStorageStatus()).toEqual({ persisted: true, usage: 1024, quota: 1e9 });
  });
  it('estimate() failure → nulls, no throw', async () => {
    setStorage({ persisted: async () => false, estimate: async () => { throw new Error('x'); } });
    expect(await getStorageStatus()).toEqual({ persisted: false, usage: null, quota: null });
  });
});
