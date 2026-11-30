import type { Transaction } from './types';

/** کلید مقایسه دلیل: ي/ى→ی، ك→ک، حذف نیم‌فاصله، فاصله‌های پیاپی → یکی، trim. */
export function normalizeReason(s: string): string {
  return s
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/‌/g, '')
    .replace(/\s+/g, ' ')
    .trim()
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
