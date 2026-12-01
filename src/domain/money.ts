import { MoneyOverflowError, type DisplayUnit } from './types';

const DIGIT_MAP: Record<string, string> = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

function assertSafe(n: number): number {
  if (!Number.isSafeInteger(n)) throw new MoneyOverflowError();
  return n;
}

// Invisible marks that come along with text pasted from Persian pages/messengers.
const INVISIBLE = /[\u200B-\u200F\u061C\u202A-\u202E\u2066-\u2069\uFEFF]/g;
// Integer part: plain digits, or groups of exactly 3 separated by one of space ٬ , ،
const INTEGER_RE = /^(?:\d+|\d{1,3}(?:[\s٬,،]\d{3})+)$/;

/**
 * Parses user-typed amount text into an integer in the currency's smallest unit.
 * Accepts Persian/Arabic/Latin digits, thousands separators only between groups
 * of three (space, ٬ , ،), and ٫ or `.` as decimal mark. Returns null otherwise —
 * so "12,5" is rejected instead of silently becoming 125.
 * Zero parses to 0 — rejecting it is the schema's job.
 *
 * Toman → rial: the base currency is typed in toman and parsed with decimals = 1;
 * the result is already rial. There is deliberately no separate ×10 helper.
 */
export function parseAmountInput(input: string, decimals: number): number | null {
  const normalized = input
    .replace(INVISIBLE, '')
    .replace(/[۰-۹٠-٩]/g, (d) => DIGIT_MAP[d] ?? d)
    .replace(/٫/g, '.')
    .trim();
  const [intPart = '', frac = '', ...rest] = normalized.split('.');
  if (rest.length > 0 || !INTEGER_RE.test(intPart)) return null;
  if (normalized.includes('.') && !/^\d+$/.test(frac)) return null;
  if (frac.length > decimals) return null;
  const whole = intPart.replace(/[\s٬,،]/g, '');
  // Build the integer from strings — never multiply a float.
  const value = Number(whole + frac.padEnd(decimals, '0'));
  return Number.isSafeInteger(value) ? value : null;
}

export function sumSafe(values: readonly number[]): number {
  let total = 0;
  for (const v of values) total = assertSafe(total + v);
  return total;
}

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const toFaDigits = (s: string): string => s.replace(/\d/g, (d) => FA_DIGITS[Number(d)]!);
const groupThousands = (digits: string): string => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');

/** تبدیل مبلغ ارزی (واحد خُرد) به ریال؛ تنها نقطه گردکردن در کل برنامه (نیمه به بالا، متقارن). */
export function toBase(amount: number, decimals: number, rateRialPerUnit: number): number {
  const n = BigInt(Math.abs(amount)) * BigInt(rateRialPerUnit);
  const d = 10n ** BigInt(decimals);
  const rounded = (n * 2n + d) / (2n * d);
  const result = Number(rounded) * (amount < 0 ? -1 : 1);
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) throw new MoneyOverflowError();
  return result;
}

/** نمایش مبلغ ریالی به ریال یا تومان با ارقام فارسی. */
export function formatMoney(rial: number, unit: DisplayUnit, opts: { sign?: boolean } = {}): string {
  const abs = Math.abs(rial);
  let body: string;
  if (unit === 'rial') {
    body = groupThousands(String(abs));
  } else {
    const whole = Math.floor(abs / 10);
    const rem = abs % 10;
    body = groupThousands(String(whole)) + (rem !== 0 ? `٫${rem}` : '');
  }
  const prefix = rial < 0 ? '−' : opts.sign && rial > 0 ? '+' : '';
  return prefix + toFaDigits(body);
}
