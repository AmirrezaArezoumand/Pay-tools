import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { faDigits, yearMonthOf, yearRange } from '@/domain/periods';
import type { Calendar, DateRange, ISODate } from '@/domain/types';

const addDays = (date: ISODate, n: number): ISODate => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/** Year picker: previous / next and a year select. `onGo` receives any day inside the target year. */
export function YearNav({ range, calendar, years, onGo }: { range: DateRange; calendar: Calendar; years: readonly number[]; onGo: (day: ISODate) => void }) {
  const { year } = yearMonthOf(range.start, calendar);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="icon" aria-label="سال قبل" onClick={() => onGo(addDays(range.start, -1))}><ChevronRight aria-hidden /></Button>
      <Select aria-label="سال" className="w-28" value={year} onChange={(e) => onGo(yearRange(calendar, Number(e.target.value)).start)}>
        {years.map((y) => <option key={y} value={y}>{faDigits(y)}</option>)}
      </Select>
      <Button variant="outline" size="icon" aria-label="سال بعد" onClick={() => onGo(addDays(range.end, 1))}><ChevronLeft aria-hidden /></Button>
    </div>
  );
}
