import { useState } from 'react';
import { Money } from '@/components/common/Money';
import { Button } from '@/components/ui/button';
import { formatDate, faDigits } from '@/domain/periods';
import type { Calendar, Category, DisplayUnit, ISODate, Transaction } from '@/domain/types';
import { UNCATEGORIZED } from '@/domain/report-model';
import { paginate } from '@/lib/history-filter';

/** Every transaction of the report, 50 per page, in the order the model gives (date, then creation). */
export function ReportTransactions({ transactions, categories, unit, calendar, today }: {
  transactions: readonly Transaction[]; categories: readonly Category[]; unit: DisplayUnit; calendar: Calendar; today: ISODate;
}) {
  const [requested, setPage] = useState(1);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const page = paginate(transactions, requested); // clamps when the data shrinks under a stale page number
  return (
    <section aria-labelledby="rt-h" className="rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3">
      <h2 id="rt-h" className="mb-3 text-base font-semibold">تراکنش‌های این بازه ({faDigits(transactions.length)})</h2>
      {transactions.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">در این بازه تراکنشی ثبت نشده است</p>
      ) : (
        <>
          <ul aria-label="فهرست تراکنش‌های گزارش" className="divide-y divide-border">
            {page.items.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{t.reason}</span>
                  <span className="text-xs text-muted">
                    {names.get(t.categoryId) ?? UNCATEGORIZED.name} · {formatDate(t.date, calendar)}
                    {t.date > today && <span className="ms-2 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-amber-700 dark:text-amber-400">آینده</span>}
                  </span>
                </span>
                <Money rial={t.type === 'income' ? t.baseAmount : -t.baseAmount} unit={unit} tone={t.type === 'income' ? 'income' : 'expense'} sign />
              </li>
            ))}
          </ul>
          {page.pages > 1 && (
            <nav aria-label="صفحه‌بندی" className="mt-3 flex items-center justify-center gap-3">
              <Button variant="outline" size="sm" aria-label="صفحه قبل" disabled={page.page <= 1} onClick={() => setPage(page.page - 1)}>قبلی</Button>
              <span className="text-sm text-muted">صفحه {faDigits(page.page)} از {faDigits(page.pages)}</span>
              <Button variant="outline" size="sm" aria-label="صفحه بعد" disabled={page.page >= page.pages} onClick={() => setPage(page.page + 1)}>بعدی</Button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
