import { MoneyOverflowError } from '@/domain/types';

export type DataErrorCode = 'quota' | 'closed' | 'version' | 'validation' | 'not-found' | 'conflict' | 'overflow' | 'unknown';

const MESSAGES: Record<DataErrorCode, string> = {
  quota: 'فضای ذخیره‌سازی مرورگر پر است. تراکنش ذخیره نشد. یک پشتیبان بگیرید و فضای مرورگر را آزاد کنید.',
  closed: 'برنامه در تب دیگری به‌روز شد. لطفاً صفحه را تازه کنید.',
  version: 'برنامه در تب دیگری به‌روز شد. لطفاً صفحه را تازه کنید.',
  validation: 'اطلاعات واردشده معتبر نیست.',
  'not-found': 'رکورد پیدا نشد.',
  conflict: 'این تغییر با داده موجود تداخل دارد.',
  overflow: 'مبلغ از حد مجاز بزرگ‌تر است',
  unknown: 'ذخیره‌سازی با خطا مواجه شد. داده‌ای تغییر نکرد.',
};

export class DataError extends Error {
  readonly code: DataErrorCode;
  readonly userMessage: string;
  constructor(code: DataErrorCode, opts: { message?: string; cause?: unknown } = {}) {
    const userMessage = opts.message ?? MESSAGES[code];
    super(userMessage, { cause: opts.cause });
    this.name = 'DataError';
    this.code = code;
    this.userMessage = userMessage;
  }
}

const NAME_TO_CODE: Record<string, DataErrorCode> = {
  QuotaExceededError: 'quota',
  DatabaseClosedError: 'closed',
  VersionError: 'version',
  VersionChangeError: 'version',
};

function zodMessage(err: unknown): string | null {
  if (err && typeof err === 'object' && (err as { name?: unknown }).name === 'ZodError') {
    const issues = (err as { issues?: { message?: string }[] }).issues;
    const msg = issues?.[0]?.message;
    // Only our own Persian messages are shown; library defaults are English.
    return msg && /[\u0600-\u06FF]/.test(msg) ? msg : MESSAGES.validation;
  }
  return null;
}

export function toDataError(err: unknown): DataError {
  if (err instanceof DataError) return err;
  if (err instanceof MoneyOverflowError) return new DataError('overflow', { message: err.message, cause: err });
  const zod = zodMessage(err);
  if (zod !== null) return new DataError('validation', { message: zod, cause: err });
  // Dexie may wrap an error thrown inside a transaction; recover our own DataError first.
  for (let e: unknown = err, depth = 0; e && typeof e === 'object' && depth < 4; e = (e as { inner?: unknown }).inner ?? (e as { cause?: unknown }).cause, depth++) {
    if (e instanceof DataError) return e;
  }
  // Dexie wraps the real cause (e.g. AbortError around QuotaExceededError) in `inner`.
  for (let e: unknown = err, depth = 0; e && typeof e === 'object' && depth < 4; e = (e as { inner?: unknown }).inner, depth++) {
    const code = NAME_TO_CODE[(e as { name?: string }).name ?? ''];
    if (code) return new DataError(code, { cause: err });
  }
  return new DataError('unknown', { cause: err });
}

export async function withDataErrors<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw toDataError(err);
  }
}
