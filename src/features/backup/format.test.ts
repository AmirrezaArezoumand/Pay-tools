import { formatCount } from './format';

describe('formatCount', () => {
  it('groups thousands in Persian digits', () => {
    expect(formatCount(0)).toBe('۰');
    expect(formatCount(999)).toBe('۹۹۹');
    expect(formatCount(1000)).toBe('۱٬۰۰۰');
    expect(formatCount(10000)).toBe('۱۰٬۰۰۰');
    expect(formatCount(1234567)).toBe('۱٬۲۳۴٬۵۶۷');
  });
});
