import { parseAmountInput, sumSafe, tomanToRial } from './money';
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

it('tomanToRial', () => expect(tomanToRial(125000)).toBe(1250000));
it('tomanToRial throws when unsafe', () =>
  expect(() => tomanToRial(Number.MAX_SAFE_INTEGER)).toThrow(MoneyOverflowError));
it('sumSafe adds', () => expect(sumSafe([1, 2, 3])).toBe(6));
it('sumSafe throws on overflow', () =>
  expect(() => sumSafe([Number.MAX_SAFE_INTEGER, 1])).toThrow(MoneyOverflowError));
it('sumSafe of empty is 0', () => expect(sumSafe([])).toBe(0));
