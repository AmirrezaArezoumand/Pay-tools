import { formatShare } from './format-share';

describe('formatShare (basis points → Persian percent text)', () => {
  it.each([
    [10000, '۱۰۰٪'], [5000, '۵۰٪'], [0, '۰٪'], [3334, '۳۳٫۳۴٪'], [3333, '۳۳٫۳۳٪'], [1250, '۱۲٫۵٪'], [1, '۰٫۰۱٪'],
  ])('%i → %s', (bp, text) => expect(formatShare(bp)).toBe(text));

  it('three equal thirds written out add up to exactly 100', () => {
    const parts = [3334, 3333, 3333].map((bp) => Number(formatShare(bp).replace('٪', '').replace('٫', '.').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))));
    expect(Math.round(parts.reduce((a, b) => a + b, 0) * 100) / 100).toBe(100);
  });
});
