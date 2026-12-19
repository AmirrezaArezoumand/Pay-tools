import { HiddenChart } from '@/components/ui/hidden-chart';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMoney } from '@/domain/money';
import { faDigits, formatDate } from '@/domain/periods';
import type { Calendar, DisplayUnit, ISODate } from '@/domain/types';

const EMPTY = 'داده‌ای برای این بازه وجود ندارد';

/** Day-of-month number in the display calendar: «۱۴۰۵/۰۹/۰۸» → «۸». */
const dayLabel = (date: ISODate, cal: Calendar) => faDigits(Number(formatDate(date, cal).slice(-2).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))));

/** Income and expense per day. The bars are aria-hidden; the table below carries the exact figures. */
export function DailyChart({ rows, unit, calendar }: { rows: readonly { date: ISODate; income: number; expense: number }[]; unit: DisplayUnit; calendar: Calendar }) {
  if (!rows.some((r) => r.income !== 0 || r.expense !== 0)) return <p className="py-8 text-center text-sm text-muted">{EMPTY}</p>;
  const fmt = (v: unknown) => formatMoney(Number(v), unit);
  // Recharts lays out left→right; reversing puts day 1 on the right, as a Persian reader expects.
  const data = [...rows].reverse().map((r) => ({ label: dayLabel(r.date, calendar), income: r.income, expense: r.expense }));
  return (
    <div>
      <HiddenChart className="h-56 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }} barGap={1}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" tick={{ fill: 'var(--muted)', fontSize: 11 }} />
            <YAxis hide />
            <Tooltip formatter={(v, name) => [fmt(v), name === 'income' ? 'درآمد' : 'هزینه']} labelFormatter={(l) => `روز ${l}`} cursor={{ fill: 'var(--border)', opacity: 0.4 }}
              contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, direction: 'rtl' }} />
            <Bar dataKey="income" fill="var(--income)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="expense" fill="var(--expense)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </HiddenChart>
      <div className="mt-2 flex justify-center gap-4 text-xs text-muted" aria-hidden="true">
        <span className="inline-flex items-center gap-1"><i className="inline-block size-2.5 rounded-sm bg-income" />درآمد</span>
        <span className="inline-flex items-center gap-1"><i className="inline-block size-2.5 rounded-sm bg-expense" />هزینه</span>
      </div>
      <table className="sr-only">
        <caption>درآمد و هزینهٔ روزانه ({unit === 'toman' ? 'تومان' : 'ریال'})</caption>
        <thead><tr><th scope="col">روز</th><th scope="col">درآمد</th><th scope="col">هزینه</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.date}><th scope="row">{formatDate(r.date, calendar)}</th><td>{fmt(r.income)}</td><td>{fmt(r.expense)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
