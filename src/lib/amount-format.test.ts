import { formatAmountText } from './amount-format';

describe('formatAmountText', () => {
  it.each([
    ['۱۲۵۰۰۰۰', 0, '۱٬۲۵۰٬۰۰۰'],
    ['1250000', 1, '۱٬۲۵۰٬۰۰۰'],
    ['١,٢٥٠', 0, '۱٬۲۵۰'],
    [' 1 250 ', 0, '۱٬۲۵۰'],
    ['۱٬۲۵۰۰', 0, '۱۲٬۵۰۰'], // our own separator is always re-derived
    ['۱۰.۵', 1, '۱۰٫۵'],
    ['۱۰٫', 0, '۱۰'],
    ['.5', 1, '۰٫۵'],
    ['5.', 2, '۵٫'],
    ['007', 0, '۷'],
    ['0', 0, '۰'],
    ['', 0, ''],
    ['‏۱۲۵‎', 0, '۱۲۵'],
  ])('%j (decimals %i) → %j', (raw, dec, want) => expect(formatAmountText(raw as string, dec as number)).toBe(want));

  it.each(['۱۲a', '12,5', '1,25,000', '-۵', '۱۲٫۳٫۴', '۱۰٫۵۵'])('leaves %j untouched so validation can reject it (never silently truncated)', (raw) =>
    expect(formatAmountText(raw, raw === '۱۰٫۵۵' ? 1 : 2)).toBe(raw));
});

it('too many decimals for the currency is left for validation, not cut', () => expect(formatAmountText('۱۰٫۵', 0)).toBe('۱۰٫۵'));

import { amountToText } from './amount-format';
describe('amountToText (stored integer → editable text)', () => {
  it.each([
    [12500000, 1, '۱٬۲۵۰٬۰۰۰'], // rial → toman
    [12500005, 1, '۱٬۲۵۰٬۰۰۰٫۵'],
    [5000, 2, '۵۰'],
    [5025, 2, '۵۰٫۲۵'],
    [5, 2, '۰٫۰۵'],
    [1, 0, '۱'],
  ])('%i with %i decimals → %s', (n, d, want) => expect(amountToText(n, d)).toBe(want));
});
