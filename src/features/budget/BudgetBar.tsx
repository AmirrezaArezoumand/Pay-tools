import type { BudgetRow } from '@/domain/budget-view';
import { formatMoney } from '@/domain/money';
import { faDigits } from '@/domain/periods';
import type { DisplayUnit } from '@/domain/types';
import { cn } from '@/lib/cn';

const FILL = { ok: 'bg-income', warning: 'bg-yellow-500', over: 'bg-expense' } as const;

/** Status text that never relies on colour: percentage used, «نزدیک سقف» from 80%, the overrun amount from 100%. */
export function budgetText(row: BudgetRow, unit: DisplayUnit): string {
  const pct = `${faDigits(Math.floor(row.ratioBp / 100))}٪`;
  if (row.level === 'over' && row.overBy === 0) return `به سقف رسیده (${pct} مصرف شده)`;
  if (row.level === 'over') return `از سقف گذشته: ${formatMoney(row.overBy, unit)} ${unit === 'toman' ? 'تومان' : 'ریال'} بیشتر (${pct} مصرف شده)`;
  return row.level === 'warning' ? `${pct} مصرف شده — نزدیک سقف` : `${pct} مصرف شده`;
}

/** Progress bar + text of one capped row. The bar stops at full width; the text says how far over it is. */
export function BudgetBar({ row, unit, label }: { row: BudgetRow; unit: DisplayUnit; label: string }) {
  if (row.limit === null) return <p className="text-sm text-muted">سقفی تعریف نشده</p>;
  const pct = Math.min(100, Math.floor(row.ratioBp / 100));
  return (
    <div className="flex flex-col gap-1">
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${faDigits(Math.floor(row.ratioBp / 100))}٪ مصرف شده`} className="h-2.5 overflow-hidden rounded-full bg-bg">
        <div className={cn('h-full rounded-full', FILL[row.level])} style={{ width: `${pct}%` }} />
      </div>
      <p className={cn('text-sm', row.level === 'over' && 'font-medium text-expense', row.level === 'warning' && 'font-medium')}>
        {budgetText(row, unit)}
        <span className="text-muted"> · {formatMoney(row.spent, unit)} از {formatMoney(row.limit, unit)}</span>
      </p>
    </div>
  );
}
