import { TrendingDown, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { faDigits } from '@/domain/periods';
import { cn } from '@/lib/cn';

/** Percent change vs the previous period. null (no basis to compare) shows «—», never ∞ or NaN. */
function Change({ pct, goodWhenUp }: { pct: number | null; goodWhenUp: boolean }) {
  if (pct === null) return <span className="text-sm text-muted" aria-label="بدون مقایسه">—</span>;
  const up = pct > 0;
  const good = pct === 0 ? null : up === goodWhenUp;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={cn('inline-flex items-center gap-1 text-sm', good === null ? 'text-muted' : good ? 'text-income' : 'text-expense')}>
      {pct !== 0 && <Icon aria-hidden className="size-4" />}
      <span>{faDigits(Math.abs(pct))}٪</span>
      <span className="text-xs text-muted">{pct === 0 ? 'بدون تغییر' : up ? 'افزایش' : 'کاهش'} نسبت به کل ماه قبل</span>
    </span>
  );
}

export function KpiCard({ title, subtitle, children, changePct, goodWhenUp = true, footer }: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** undefined = this card has no comparison (e.g. balance); null = comparison impossible */
  changePct?: number | null;
  goodWhenUp?: boolean;
  footer?: ReactNode;
}) {
  return (
    <section role="group" aria-label={title} className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-5 max-lg:rounded-xl max-lg:p-3.5">
      <header className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-muted">{title}</h2>
        {subtitle && <span className="text-xs text-muted">{subtitle}</span>}
      </header>
      <div className="text-xl font-bold lg:text-2xl">{children}</div>
      {changePct !== undefined && <Change pct={changePct} goodWhenUp={goodWhenUp} />}
      {footer}
    </section>
  );
}
