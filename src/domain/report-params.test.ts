import { parseReportParams, reportHref } from './report-params';

const p = (q: string) => new URLSearchParams(q);
const TODAY = '2026-12-05'; // 14 Azar 1405

describe('parseReportParams', () => {
  it('no params → current period, not a fallback', () => {
    expect(parseReportParams('month', p(''), TODAY, 'jalali')).toEqual({ range: { start: '2026-11-22', end: '2026-12-21' }, fellBack: false });
    expect(parseReportParams('year', p(''), TODAY, 'jalali').range).toEqual({ start: '2026-03-21', end: '2027-03-20' });
    expect(parseReportParams('range', p(''), TODAY, 'jalali').fellBack).toBe(false);
  });
  it('d picks the Jalali month that contains it (30 Aban is Aban, not Azar)', () => {
    expect(parseReportParams('month', p('d=2026-11-21'), TODAY, 'jalali').range).toEqual({ start: '2026-10-23', end: '2026-11-21' });
    expect(parseReportParams('month', p('d=2026-11-22'), TODAY, 'jalali').range.start).toBe('2026-11-22');
  });
  it('the same d gives a Gregorian calendar month when the calendar is Gregorian', () => {
    expect(parseReportParams('month', p('d=2026-11-21'), TODAY, 'gregorian').range).toEqual({ start: '2026-11-01', end: '2026-11-30' });
  });
  it('year of a leap Esfand day', () => {
    expect(parseReportParams('year', p('d=2025-03-20'), TODAY, 'jalali').range).toEqual({ start: '2024-03-20', end: '2025-03-20' });
  });
  it('range uses from/to as given', () => {
    expect(parseReportParams('range', p('from=2026-11-01&to=2026-11-15'), TODAY, 'jalali')).toEqual({ range: { start: '2026-11-01', end: '2026-11-15' }, fellBack: false });
    expect(parseReportParams('range', p('from=2026-11-10&to=2026-11-10'), TODAY, 'jalali').range).toEqual({ start: '2026-11-10', end: '2026-11-10' });
  });
  it.each([
    ['month', 'd=abc'], ['month', 'd=2026-02-30'], ['month', 'd=<script>alert(1)</script>'], ['month', 'd=' + 'x'.repeat(5000)],
    ['year', 'd=2026-13-01'], ['range', 'from=2026-11-20&to=2026-11-01'], ['range', 'from=2026-11-01'], ['range', 'to=2026-11-01'], ['range', 'from=bad&to=2026-11-01'],
  ] as const)('%s with %s falls back to the current period', (kind, q) => {
    const r = parseReportParams(kind, p(q), TODAY, 'jalali');
    expect(r.fellBack).toBe(true);
    expect(r.range.start <= TODAY && TODAY <= r.range.end).toBe(true);
  });
});

describe('reportHref', () => {
  it('builds URLs the parser reads back', () => {
    expect(reportHref('month', '2026-12-05')).toBe('/reports/monthly?d=2026-12-05');
    expect(reportHref('year', '2026-12-05')).toBe('/reports/yearly?d=2026-12-05');
    expect(reportHref('range', { start: '2026-11-01', end: '2026-11-15' })).toBe('/reports/range?from=2026-11-01&to=2026-11-15');
  });

  it('month/year ?d= names the period in the DISPLAY calendar, so the same URL means another range after a calendar switch (ruled, see ledger)', () => {
    const q = new URLSearchParams('d=2026-11-22');
    const jalali = parseReportParams('month', q, '2026-12-05', 'jalali').range;
    const gregorian = parseReportParams('month', q, '2026-12-05', 'gregorian').range;
    expect(jalali).toEqual({ start: '2026-11-22', end: '2026-12-21' }); // Azar 1405
    expect(gregorian).toEqual({ start: '2026-11-01', end: '2026-11-30' }); // November 2026
  });
});
