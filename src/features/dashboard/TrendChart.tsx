import { HiddenChart } from '@/components/ui/hidden-chart';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMoney } from '@/domain/money';
import type { DisplayUnit } from '@/domain/types';

const EMPTY = 'داده‌ای برای این بازه وجود ندارد';

/**
 * Income vs expense for the last months. The visual chart is aria-hidden: the screen-reader
 * (and test) view is the table below, which carries the exact figures.
 */
export interface TrendRow { range: { start: string }; label: string; income: number; expense: number }

export function TrendChart({ trend, unit, caption = 'روند درآمد و هزینه در ماه‌های اخیر' }: { trend: readonly TrendRow[]; unit: DisplayUnit; caption?: string }) {
  const hasData = trend.some((t) => t.income !== 0 || t.expense !== 0);
  if (!hasData) return <p className="py-8 text-center text-sm text-muted">{EMPTY}</p>;
  // Recharts always lays out left→right; reversing puts the oldest month on the right, as a Persian reader expects.
  const data = [...trend].reverse().map((t) => ({ label: t.label, income: t.income, expense: t.expense }));
  const fmt = (v: unknown) => formatMoney(Number(v), unit);
  return (
    <div>
      <HiddenChart className="h-56 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
            <YAxis hide />
            <Tooltip formatter={(v, name) => [fmt(v), name === 'income' ? 'درآمد' : 'هزینه']} cursor={{ fill: 'var(--border)', opacity: 0.4 }}
              contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, direction: 'rtl' }} />
            <Bar dataKey="income" name="income" fill="var(--income)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="expense" name="expense" fill="var(--expense)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </HiddenChart>
      <div className="mt-2 flex justify-center gap-4 text-xs text-muted" aria-hidden="true">
        <span className="inline-flex items-center gap-1"><i className="inline-block size-2.5 rounded-sm bg-income" />درآمد</span>
        <span className="inline-flex items-center gap-1"><i className="inline-block size-2.5 rounded-sm bg-expense" />هزینه</span>
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead><tr><th scope="col">ماه</th><th scope="col">درآمد</th><th scope="col">هزینه</th></tr></thead>
        <tbody>
          {trend.map((t) => (
            <tr key={t.range.start}><th scope="row">{t.label}</th><td>{fmt(t.income)}</td><td>{fmt(t.expense)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
