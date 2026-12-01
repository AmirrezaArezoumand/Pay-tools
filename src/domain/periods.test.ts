import {
  customRange, dayRange, formatDate, inRange, monthRange, monthsOfYear,
  monthName, previousMonth, todayISO, yearMonthOf, yearRange,
} from './periods';

describe('periods', () => {
  it('Azar 1405', () => expect(monthRange('jalali', 1405, 9)).toEqual({ start: '2026-11-22', end: '2026-12-21' }));
  it('Esfand 1403 (leap) has 30 days', () => expect(monthRange('jalali', 1403, 12).end).toBe('2025-03-20'));
  it('Esfand 1404 (non-leap) has 29 days', () => expect(monthRange('jalali', 1404, 12).end).toBe('2026-03-20'));
  it('Shahrivar ends on 31st', () => expect(monthRange('jalali', 1405, 6)).toEqual({ start: '2026-08-23', end: '2026-09-22' }));
  it('Jalali year 1405', () => expect(yearRange('jalali', 1405)).toEqual({ start: '2026-03-21', end: '2027-03-20' }));
  it('Gregorian Feb 2028 (leap)', () => expect(monthRange('gregorian', 2028, 2).end).toBe('2028-02-29'));
  it('Gregorian year', () => expect(yearRange('gregorian', 2026)).toEqual({ start: '2026-01-01', end: '2026-12-31' }));
  it('monthsOfYear is contiguous and covers the year', () => {
    const m = monthsOfYear('jalali', 1405);
    expect(m).toHaveLength(12);
    expect(m[0]!.start).toBe('2026-03-21');
    expect(m[11]!.end).toBe('2027-03-20');
    m.slice(1).forEach((r, i) => expect(r.start > m[i]!.end).toBe(true));
  });
  it('previousMonth wraps year', () => expect(previousMonth('jalali', 1405, 1)).toEqual({ year: 1404, month: 12 }));
  it('previousMonth inside year', () => expect(previousMonth('gregorian', 2026, 11)).toEqual({ year: 2026, month: 10 }));
  it('customRange rejects reversed', () => expect(() => customRange('2026-11-29', '2026-11-01')).toThrow());
  it('customRange accepts single day', () => expect(customRange('2026-11-29', '2026-11-29')).toEqual(dayRange('2026-11-29')));
  it('customRange rejects malformed date', () => expect(() => customRange('2026-13-01', '2026-13-02')).toThrow());
  it('todayISO uses local date', () => expect(todayISO(new Date(2026, 10, 29, 0, 30))).toBe('2026-11-29'));
  it('formatDate jalali', () => expect(formatDate('2026-11-29', 'jalali')).toBe('۱۴۰۵/۰۹/۰۸'));
  it('formatDate gregorian', () => expect(formatDate('2026-11-29', 'gregorian')).toBe('۲۰۲۶/۱۱/۲۹'));
  // Review Focus 3: boundaries
  it('30 Esfand 1403 falls in Esfand, 1 Farvardin 1404 does not', () => {
    const esf = monthRange('jalali', 1403, 12);
    expect(inRange('2025-03-20', esf)).toBe(true);
    expect(inRange('2025-03-21', esf)).toBe(false);
    expect(inRange('2025-03-21', monthRange('jalali', 1404, 1))).toBe(true);
  });
  it('31 Shahrivar is in Shahrivar', () => expect(inRange('2026-09-22', monthRange('jalali', 1405, 6))).toBe(true));
  it('monthRange rejects month out of 1..12', () => expect(() => monthRange('jalali', 1405, 13)).toThrow());
});

describe('calendar parts', () => {
  it('yearMonthOf jalali', () => expect(yearMonthOf('2026-11-29', 'jalali')).toEqual({ year: 1405, month: 9 }));
  it('yearMonthOf on 1 Farvardin', () => expect(yearMonthOf('2026-03-21', 'jalali')).toEqual({ year: 1405, month: 1 }));
  it('yearMonthOf gregorian', () => expect(yearMonthOf('2026-11-29', 'gregorian')).toEqual({ year: 2026, month: 11 }));
  it('monthName', () => {
    expect(monthName('jalali', 9)).toBe('آذر');
    expect(monthName('jalali', 12)).toBe('اسفند');
    expect(monthName('gregorian', 1)).toBe('ژانویه');
  });
});

describe('malformed input', () => {
  it('formatDate rejects non-ISO text', () => expect(() => formatDate('29/11/2026', 'jalali')).toThrow());
});
