import { CalendarDays, Menu, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSettings } from '@/data/hooks/queries';
import { formatDate } from '@/domain/periods';
import type { Calendar, ISODate } from '@/domain/types';
import { useToday } from '@/lib/today';
import { useUiStore } from '@/stores/ui.store';

// Saturday-first, indexed by Date.getUTCDay() (0 = Sunday).
const WEEKDAYS = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
const label = (today: ISODate, cal: Calendar) => {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}، ${formatDate(today, cal)}`;
};

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const today = useToday();
  const cal = useSettings()?.calendar ?? 'jalali';
  return (
    <header className="flex items-center gap-3 border-b border-border bg-card/80 px-3 py-2 backdrop-blur lg:px-8 lg:py-3">
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="باز کردن منو" onClick={onOpenMenu}>
        <Menu />
      </Button>
      <span className="hidden items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm sm:flex">
        <CalendarDays aria-hidden className="size-4 text-muted" />
        {label(today, cal)}
      </span>
      <div className="ms-auto">
        <Button onClick={() => useUiStore.getState().openAddTransaction()} title="میانبر: N">
          <Plus aria-hidden />
          ثبت تراکنش
        </Button>
      </div>
    </header>
  );
}
