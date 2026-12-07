import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { faDigits, monthName, monthRange, yearMonthOf } from '@/domain/periods';
import type { Calendar, DateRange, ISODate } from '@/domain/types';

const addDays = (date: ISODate, n: number): ISODate => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/** Month picker: previous / next by whole months plus month and year selects. `onGo` receives any day inside the target month. */
export function MonthNav({ range, calendar, years, onGo }: { range: DateRange; calendar: Calendar; years: readonly number[]; onGo: (day: ISODate) => void }) {
  const { year, month } = yearMonthOf(range.start, calendar);
  const go = (y: number, m: number) => onGo(monthRange(calendar, y, m).start);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="icon" aria-label="ماه قبل" onClick={() => onGo(addDays(range.start, -1))}><ChevronRight aria-hidden /></Button>
      <Select aria-label="ماه" className="w-36" value={month} onChange={(e) => go(year, Number(e.target.value))}>
        {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{monthName(calendar, i + 1)}</option>)}
      </Select>
      <Select aria-label="سال" className="w-28" value={year} onChange={(e) => go(Number(e.target.value), month)}>
        {years.map((y) => <option key={y} value={y}>{faDigits(y)}</option>)}
      </Select>
      <Button variant="outline" size="icon" aria-label="ماه بعد" onClick={() => onGo(addDays(range.end, 1))}><ChevronLeft aria-hidden /></Button>
    </div>
  );
}
