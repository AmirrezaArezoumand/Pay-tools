import type { Transaction } from './types';

const FA_AR_DIGITS: Record<string, string> = Object.fromEntries(
  [...'۰۱۲۳۴۵۶۷۸۹'].map((d, i) => [d, String(i)]).concat([...'٠١٢٣٤٥٦٧٨٩'].map((d, i) => [d, String(i)])),
);

/**
 * کلید مقایسه دلیل (فقط برای تشخیص تکراری، نه برای ذخیره):
 * ي/ى→ی، ك→ک، ارقام فارسی/عربی→لاتین، حذف کشیده، نیم‌فاصله، نویسه‌های جهت و همه فاصله‌ها؛ حروف کوچک.
 * پس «خرید‌کتاب»، «خرید کتاب» و «خریدکتاب» یکسان‌اند.
 */
export function normalizeReason(s: string): string {
  return s
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[۰-۹٠-٩]/g, (d) => FA_AR_DIGITS[d] ?? d)
    .replace(/[\u0640\u200B-\u200F\u061C\u202A-\u202E\u2066-\u2069\uFEFF\s]/g, '')
    .toLowerCase();
}

export function findDuplicates<T extends Transaction>(
  candidate: Pick<Transaction, 'id' | 'type' | 'amount' | 'currency' | 'date' | 'reason'>,
  existing: readonly T[],
): T[] {
  const key = normalizeReason(candidate.reason);
  return existing.filter(
    (t) =>
      t.deleted === 0 &&
      t.id !== candidate.id &&
      t.type === candidate.type &&
      t.amount === candidate.amount &&
      t.currency === candidate.currency &&
      t.date === candidate.date &&
      normalizeReason(t.reason) === key,
  );
}
