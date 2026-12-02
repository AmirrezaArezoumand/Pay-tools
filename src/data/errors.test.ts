import Dexie from 'dexie';
import { z } from 'zod';
import { MoneyOverflowError } from '@/domain/types';
import { DataError, toDataError, withDataErrors } from './errors';
import { nowISO, setClock } from './clock';

describe('toDataError', () => {
  it('DOMException QuotaExceededError → quota', () => {
    const e = toDataError(new DOMException('full', 'QuotaExceededError'));
    expect(e.code).toBe('quota');
    expect(e.userMessage).toContain('فضای ذخیره‌سازی مرورگر پر است');
  });
  it('Dexie QuotaExceededError → quota', () => expect(toDataError(new Dexie.QuotaExceededError('x')).code).toBe('quota'));
  it('Dexie DatabaseClosedError → closed', () => {
    const e = toDataError(new Dexie.DatabaseClosedError('x'));
    expect(e.code).toBe('closed');
    expect(e.userMessage).toBe('برنامه در تب دیگری به‌روز شد. لطفاً صفحه را تازه کنید.');
  });
  it('Dexie VersionError → version', () => expect(toDataError(new Dexie.VersionError('x')).code).toBe('version'));
  it('ZodError → validation with the field message', () => {
    const r = z.object({ reason: z.string().min(1, { error: 'دلیل را وارد کنید' }) }).safeParse({ reason: '' });
    const e = toDataError(r.error);
    expect(e.code).toBe('validation');
    expect(e.userMessage).toBe('دلیل را وارد کنید');
  });
  it('MoneyOverflowError → overflow', () => expect(toDataError(new MoneyOverflowError()).userMessage).toBe('مبلغ از حد مجاز بزرگ‌تر است'));
  it('unknown → generic message, keeps cause', () => {
    const cause = new Error('x');
    const e = toDataError(cause);
    expect(e.code).toBe('unknown');
    expect(e.userMessage).toBe('ذخیره‌سازی با خطا مواجه شد. داده‌ای تغییر نکرد.');
    expect(e.cause).toBe(cause);
  });
  it('DataError passes through unchanged', () => {
    const d = new DataError('not-found');
    expect(toDataError(d)).toBe(d);
    expect(d.userMessage).toBe('رکورد پیدا نشد.');
  });
  it('withDataErrors converts rejections', async () => {
    await expect(withDataErrors(async () => { throw new DOMException('', 'QuotaExceededError'); })).rejects.toMatchObject({ code: 'quota' });
    await expect(withDataErrors(async () => 5)).resolves.toBe(5);
  });
});

describe('clock', () => {
  afterEach(() => setClock(() => new Date()));
  it('is injectable', () => {
    setClock(() => new Date('2026-11-29T10:00:00.000Z'));
    expect(nowISO()).toBe('2026-11-29T10:00:00.000Z');
  });
});

it('recovers a DataError wrapped by Dexie (inner / cause)', () => {
  const d = new DataError('not-found');
  expect(toDataError(Object.assign(new Error('wrapped'), { inner: d }))).toBe(d);
  expect(toDataError(new Error('wrapped', { cause: d }))).toBe(d);
});

it('I5: English zod messages never reach the user', () => {
  const r = z.object({ amount: z.number() }).safeParse({});
  const e = toDataError(r.error);
  expect(e.code).toBe('validation');
  expect(e.userMessage).toBe('اطلاعات واردشده معتبر نیست.');
});
