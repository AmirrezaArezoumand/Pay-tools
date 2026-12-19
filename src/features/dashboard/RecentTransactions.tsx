import { Link } from 'react-router';
import { Money } from '@/components/common/Money';
import type { Calendar, Category, DisplayUnit, ISODate, Transaction } from '@/domain/types';
import { formatDate } from '@/domain/periods';

export function RecentTransactions({ rows, categories, unit, calendar, today }: {
  rows: readonly Transaction[]; categories: readonly Category[]; unit: DisplayUnit; calendar: Calendar; today: ISODate;
}) {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  return (
    <section aria-labelledby="recent-h" className="rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="recent-h" className="text-base font-semibold">آخرین تراکنش‌ها</h2>
        <Link to="/transactions" className="text-sm text-primary hover:underline">همهٔ تراکنش‌ها</Link>
      </div>
      <ul aria-label="آخرین تراکنش‌ها" className="divide-y divide-border">
        {rows.map((t) => (
          <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{t.reason}</span>
              <span className="text-xs text-muted">
                {names.get(t.categoryId) ?? '—'} · {formatDate(t.date, calendar)}
                {t.date > today && <span className="ms-2 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-amber-700 dark:text-amber-400">آینده</span>}
              </span>
            </span>
            <Money rial={t.type === 'income' ? t.baseAmount : -t.baseAmount} unit={unit} tone={t.type === 'income' ? 'income' : 'expense'} sign />
          </li>
        ))}
      </ul>
    </section>
  );
}
