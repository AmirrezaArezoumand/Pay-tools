import { CalendarDays, Menu, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUiStore } from '@/stores/ui.store';

// Display-only; real date logic lives in src/domain/periods.ts (Phase 1).
// Built from parts so the order is always «دوشنبه، ۹ آذر ۱۴۰۵» regardless of engine defaults.
const todayLabel = () => {
  const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatToParts(new Date());
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('weekday')}، ${get('day')} ${get('month')} ${get('year')}`;
};

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  return (
    <header className="flex items-center gap-3 border-b border-border bg-card/80 px-4 py-3 backdrop-blur lg:px-8">
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="باز کردن منو" onClick={onOpenMenu}>
        <Menu />
      </Button>
      <span className="hidden items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm sm:flex">
        <CalendarDays aria-hidden className="size-4 text-muted" />
        {todayLabel()}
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
