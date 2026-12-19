import { HiddenChart } from '@/components/ui/hidden-chart';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import type { DonutSlice } from '@/domain/dashboard-model';
import { formatMoney } from '@/domain/money';
import type { DisplayUnit } from '@/domain/types';
import { formatShare } from '@/lib/format-share';

/** Expense split by category. The list is both the legend and the accessible version of the chart. */
export function ExpenseDonut({ slices, unit, label = 'سهم دسته‌ها از هزینه', empty = 'هزینه‌ای در این ماه ثبت نشده', onSelect }: {
  slices: readonly DonutSlice[]; unit: DisplayUnit; label?: string; empty?: string;
  /** When given, each category name becomes a button (report → history drill-down). */
  onSelect?: (slice: DonutSlice) => void;
}) {
  if (slices.length === 0) return <p className="py-8 text-center text-sm text-muted">{empty}</p>;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <HiddenChart className="size-44 shrink-0" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Pie data={slices as DonutSlice[]} dataKey="total" nameKey="name" innerRadius="60%" outerRadius="100%" paddingAngle={slices.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
              {slices.map((s) => <Cell key={s.categoryId} fill={s.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </HiddenChart>
      <ul aria-label={label} className="w-full min-w-0 flex-1 space-y-2">
        {slices.map((s) => (
          <li key={s.categoryId} className="flex items-center gap-2 text-sm">
            <i aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ background: s.color }} />
            {onSelect && s.categoryId !== 'other' ? (
              <button type="button" aria-label={`نمایش تراکنش‌های ${s.name}`} onClick={() => onSelect(s)} className="min-w-0 flex-1 truncate text-start hover:underline focus-visible:underline">{s.name}</button>
            ) : (
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
            )}
            <span className="tabular-nums text-muted">{formatMoney(s.total, unit)}</span>
            <span className="w-14 text-end font-medium tabular-nums">{formatShare(s.shareBp)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
