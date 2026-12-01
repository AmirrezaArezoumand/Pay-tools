import { formatMoney, parseAmountInput, sumSafe, toBase } from './money';
import { MoneyOverflowError } from './types';

describe('parseAmountInput', () => {
  it.each([
    ['۱٬۲۵۰٬۰۰۰', 0, 1250000],
    ['١,٢٥٠', 0, 1250],
    [' 1 250 ', 0, 1250],
    ['12.5', 2, 1250],
    ['۱۲٫۵', 2, 1250],
    ['0.05', 2, 5],
    ['0', 0, 0],
  ])('%s (decimals %i) → %i', (inp, d, out) => {
    expect(parseAmountInput(inp, d)).toBe(out);
  });

  it.each([
    ['', 0],
    ['   ', 0],
    ['12a', 0],
    ['۱٫۲٫۳', 2],
    ['1.5', 0],
    ['1.234', 2],
    ['-5', 0],
    ['9007199254740993', 0],
  ])('rejects %j', (inp, d) => {
    expect(parseAmountInput(inp, d)).toBeNull();
  });
});

it('sumSafe adds', () => expect(sumSafe([1, 2, 3])).toBe(6));
it('sumSafe throws on overflow', () =>
  expect(() => sumSafe([Number.MAX_SAFE_INTEGER, 1])).toThrow(MoneyOverflowError));
it('sumSafe of empty is 0', () => expect(sumSafe([])).toBe(0));

describe('toBase / formatMoney (Task 1.3)', () => {
  it('USD to rial', () => expect(toBase(5000, 2, 950000)).toBe(47500000)); // 50.00 USD × ۹۵٬۰۰۰ تومان
  it('rounds half up', () => expect(toBase(1, 2, 50)).toBe(1)); // 0.5 → 1
  it('rounds down below half', () => expect(toBase(1, 2, 49)).toBe(0));
  it('base currency (decimals 0, rate 1) is identity', () => expect(toBase(123, 0, 1)).toBe(123));
  it('large values exact (BigInt path)', () =>
    expect(toBase(99999999, 2, 1_000_000_000)).toBe(999999990000000));
  it('throws when result unsafe', () =>
    expect(() => toBase(Number.MAX_SAFE_INTEGER, 0, 10)).toThrow(MoneyOverflowError));
  it('format toman', () => expect(formatMoney(12500000, 'toman')).toBe('۱٬۲۵۰٬۰۰۰'));
  it('format toman with odd rial', () => expect(formatMoney(47501, 'toman')).toBe('۴٬۷۵۰٫۱'));
  it('format rial', () => expect(formatMoney(47501, 'rial')).toBe('۴۷٬۵۰۱'));
  it('format zero', () => expect(formatMoney(0, 'toman')).toBe('۰'));
  it('format negative without sign option keeps minus', () =>
    expect(formatMoney(-8000000, 'toman')).toBe('−۸۰۰٬۰۰۰'));
  it('format negative odd rial', () => expect(formatMoney(-5, 'toman')).toBe('−۰٫۵'));
  it('format with sign shows plus for positive', () =>
    expect(formatMoney(8000000, 'toman', { sign: true })).toBe('+۸۰۰٬۰۰۰'));
  it('rows sum equals total (Review Focus 1)', () => {
    const rows = [toBase(5, 2, 950010), toBase(5, 2, 950010)];
    expect(rows).toEqual([47501, 47501]);
    expect(formatMoney(sumSafe(rows), 'toman')).toBe('۹٬۵۰۰٫۲');
  });
});

describe('branch edges', () => {
  it('toBase is symmetric for negatives', () => expect(toBase(-1, 2, 50)).toBe(-1));
});

describe('review fixes', () => {
  it('rejects decimal comma that is not a thousands group', () => {
    expect(parseAmountInput('12,5', 2)).toBeNull();
    expect(parseAmountInput('0,05', 2)).toBeNull();
    expect(parseAmountInput('1 2 3 4', 0)).toBeNull();
    expect(parseAmountInput('1,25,000', 0)).toBeNull();
  });
  it('still accepts proper grouping', () => {
    expect(parseAmountInput('۱٬۲۵۰٬۰۰۰', 0)).toBe(1250000);
    expect(parseAmountInput(' 1 250 ', 0)).toBe(1250);
    expect(parseAmountInput('1,250.50', 2)).toBe(125050);
  });
  it('strips invisible direction marks from pasted text', () => {
    expect(parseAmountInput('۱۲۵‏', 0)).toBe(125);
    expect(parseAmountInput('‪۱۲۳‬', 0)).toBe(123);
    expect(parseAmountInput('﻿⁧۱٬۰۰۰⁩؜', 0)).toBe(1000);
  });
  it('has no tomanToRial (single toman→rial path: parse with 1 decimal)', async () => {
    const mod = await import('./money');
    expect('tomanToRial' in mod).toBe(false);
    expect(parseAmountInput('۱۲۰٬۰۰۰٫۵', 1)).toBe(1200005);
  });
});
