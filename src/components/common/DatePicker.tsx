import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { addDays, dayOfMonth, monthGrid, parseDateInput } from '@/domain/calendar-grid';
import { faDigits, formatDate, monthName, todayISO, yearMonthOf } from '@/domain/periods';
import type { Calendar, ISODate } from '@/domain/types';

const WEEKDAYS = {
  jalali: ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'],
  gregorian: ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش'],
} as const;
const INVALID = 'تاریخ نامعتبر است';

interface Props {
  label: string;
  value: ISODate;
  onChange: (date: ISODate) => void;
  calendar: Calendar;
  /** Lets a form refuse to submit while the typed text is not a real date. */
  onValidityChange?: (valid: boolean) => void;
}

/** Typed date (any digit script) or popup calendar; the value is always Gregorian ISO. */
export function DatePicker({ label, value, onChange, calendar, onValidityChange }: Props) {
  const id = useId();
  const [text, setText] = useState(() => formatDate(value, calendar));
  const [invalid, setInvalid] = useState(false);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => yearMonthOf(value, calendar));
  const [focused, setFocused] = useState<ISODate>(value);
  const [synced, setSynced] = useState({ value, calendar });
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);

  // Follow the parent value (e.g. calendar switched, form reset) without an effect.
  if (synced.value !== value || synced.calendar !== calendar) {
    setSynced({ value, calendar });
    setText(formatDate(value, calendar));
    setInvalid(false);
    setView(yearMonthOf(value, calendar));
    setFocused(value);
  }

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  useEffect(() => {
    if (!open || !moved.current) return;
    moved.current = false;
    root.current?.querySelector<HTMLButtonElement>(`[data-date="${focused}"]`)?.focus();
  }, [focused, open, view]);

  const pick = (date: ISODate) => {
    setText(formatDate(date, calendar));
    setInvalid(false);
    onValidityChange?.(true);
    setOpen(false);
    onChange(date);
    toggle.current?.focus();
  };

  const commitText = () => {
    const parsed = parseDateInput(text, calendar);
    if (parsed === null) { setInvalid(true); onValidityChange?.(false); return; }
    setInvalid(false);
    onValidityChange?.(true);
    setText(formatDate(parsed, calendar));
    if (parsed !== value) onChange(parsed);
  };

  const openPopup = () => {
    const base = parseDateInput(text, calendar) ?? value;
    setView(yearMonthOf(base, calendar));
    setFocused(base);
    setOpen((o) => !o);
  };

  const shiftMonth = (d: 1 | -1) =>
    setView(({ year, month }) => {
      const m = month + d;
      return m < 1 ? { year: year - 1, month: 12 } : m > 12 ? { year: year + 1, month: 1 } : { year, month: m };
    });

  const onGridKey = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = addDays(focused, step);
    moved.current = true;
    setFocused(next);
    setView(yearMonthOf(next, calendar));
  };

  const grid = monthGrid(calendar, view.year, view.month);
  const dayLabel = (d: ISODate) => `${faDigits(dayOfMonth(d, calendar))} ${monthName(calendar, view.month)} ${faDigits(view.year)}`;
  const today = todayISO();

  return (
    <div
      ref={root}
      className="relative flex flex-col gap-1.5"
      // Whatever inside has focus (button or grid), Esc closes just the popup, never an enclosing dialog.
      onKeyDown={(e) => { if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); toggle.current?.focus(); } }}
    >
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <div className="flex gap-2">
        <Input
          id={id}
          dir="ltr"
          inputMode="numeric"
          className="text-start"
          value={text}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-err` : undefined}
          onChange={(e) => { setText(e.target.value); setInvalid(false); }}
          onBlur={commitText}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitText(); } }}
        />
        <Button ref={toggle} type="button" variant="outline" size="icon" aria-label="باز کردن تقویم" aria-expanded={open} onClick={openPopup}>
          <CalendarDays />
        </Button>
      </div>
      {invalid && <p id={`${id}-err`} className="text-xs text-expense">{INVALID}</p>}

      {open && (
        <div className="absolute start-0 top-full z-20 mt-1 w-72 rounded-xl border border-border bg-card p-3 shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <Button type="button" variant="ghost" size="icon" aria-label="ماه بعد" onClick={() => shiftMonth(1)}><ChevronLeft /></Button>
            <span className="text-sm font-bold">{monthName(calendar, view.month)} {faDigits(view.year)}</span>
            <Button type="button" variant="ghost" size="icon" aria-label="ماه قبل" onClick={() => shiftMonth(-1)}><ChevronRight /></Button>
          </div>
          <div role="grid" aria-label="تقویم" onKeyDown={onGridKey}>
            <div role="row" className="grid grid-cols-7 text-center text-xs text-muted">
              {WEEKDAYS[calendar].map((w) => <span key={w} role="columnheader" className="py-1">{w}</span>)}
            </div>
            {grid.map((week, i) => (
              <div key={i} role="row" className="grid grid-cols-7">
                {week.map((d, j) =>
                  d === null ? (
                    <span key={j} role="presentation" />
                  ) : (
                    <span key={j} role="gridcell" className="flex justify-center">
                      <button
                        type="button"
                        data-date={d}
                        aria-label={dayLabel(d)}
                        aria-pressed={d === value}
                        tabIndex={d === focused ? 0 : -1}
                        onClick={() => pick(d)}
                        onFocus={() => setFocused(d)}
                        className={`size-9 rounded-lg text-sm hover:bg-bg aria-pressed:bg-primary aria-pressed:text-primary-fg ${d === today ? 'font-bold ring-1 ring-primary' : ''}`}
                      >
                        {faDigits(dayOfMonth(d, calendar))}
                      </button>
                    </span>
                  ),
                )}
              </div>
            ))}
          </div>
          <Button type="button" variant="ghost" size="sm" className="mt-2 w-full" onClick={() => pick(today)}>امروز</Button>
        </div>
      )}
    </div>
  );
}
