import { addDays, dayOfMonth, monthGrid, parseDateInput } from './calendar-grid';

describe('monthGrid', () => {
  it('Azar 1405: starts 2026-11-22 (Sunday → column 1 of a Saturday-first week), 30 days', () => {
    const g = monthGrid('jalali', 1405, 9);
    const days = g.flat().filter((d): d is string => d !== null);
    expect(days).toHaveLength(30);
    expect(days[0]).toBe('2026-11-22');
    expect(days.at(-1)).toBe('2026-12-21');
    expect(g[0]!.indexOf('2026-11-22')).toBe(1); // 2026-11-22 is a Sunday; week starts Saturday
    g.forEach((w) => expect(w).toHaveLength(7));
  });
  it('Esfand 1403 (leap) has 30 days, Esfand 1404 has 29', () => {
    expect(monthGrid('jalali', 1403, 12).flat().filter(Boolean)).toHaveLength(30);
    expect(monthGrid('jalali', 1404, 12).flat().filter(Boolean)).toHaveLength(29);
  });
  it('Gregorian weeks start on Sunday; Feb 2028 has 29 days', () => {
    const g = monthGrid('gregorian', 2028, 2);
    expect(g.flat().filter(Boolean)).toHaveLength(29);
    expect(g[0]!.indexOf('2028-02-01')).toBe(2); // Tuesday
  });
});

describe('addDays / dayOfMonth', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('dayOfMonth in each calendar', () => {
    expect(dayOfMonth('2026-11-29', 'jalali')).toBe(8);
    expect(dayOfMonth('2026-11-29', 'gregorian')).toBe(29);
    expect(dayOfMonth('2025-03-20', 'jalali')).toBe(30); // 30 Esfand 1403
  });
});

describe('parseDateInput', () => {
  it.each([
    ['۱۴۰۵/۰۹/۰۸', 'jalali', '2026-11-29'],
    ['1405-9-8', 'jalali', '2026-11-29'],
    ['١٤٠٥.٩.٨', 'jalali', '2026-11-29'],
    ['‏۱۴۰۵/۰۹/۰۸‎', 'jalali', '2026-11-29'],
    ['۱۴۰۳/۱۲/۳۰', 'jalali', '2025-03-20'],
    ['2026-11-29', 'gregorian', '2026-11-29'],
    ['29/11/2026', 'gregorian', null],
  ])('%s (%s) → %s', (text, cal, want) => expect(parseDateInput(text, cal as 'jalali' | 'gregorian')).toBe(want));
  it.each(['۱۴۰۵/۱۲/۳۰', '۱۴۰۵/۱۳/۰۱', '۱۴۰۵/۰۷/۳۱', '۱۴۰۵/۰۰/۱۰', '۱۴۰۵/۰۱/۰۰', '۱۴۰۵/۰۹', 'abc', '', '۱۴۰۵/۰۹/۰۸/۱', '۵/۹/۸', '۹۹۹۹/۰۱/۰۱'])(
    'rejects %s', (text) => expect(parseDateInput(text, 'jalali')).toBeNull());
  it('rejects 30 Feb in gregorian', () => expect(parseDateInput('2026-02-30', 'gregorian')).toBeNull());
});
