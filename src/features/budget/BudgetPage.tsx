import { useEffect, useMemo } from 'react';
import { useDb } from '@/data/hooks/db-context';
import { useBudgets, useCategories, useSettings, useTransactions } from '@/data/hooks/queries';
import { setCategoryBudget, setOverallBudget } from '@/data/repos/budgets.repo';
import { buildBudgetView } from '@/domain/budget-view';
import { faDigits, monthName } from '@/domain/periods';
import { useToday } from '@/lib/today';
import { BudgetBar } from './BudgetBar';
import { LimitEditor } from './LimitEditor';

export function BudgetPage() {
  const db = useDb();
  const txs = useTransactions();
  const budgets = useBudgets();
  const categories = useCategories({ includeArchived: true });
  const settings = useSettings();
  const today = useToday();

  useEffect(() => { document.title = 'بودجه — حسابداری شخصی'; }, []);

  const view = useMemo(
    () => (txs && budgets && categories && settings ? buildBudgetView({ txs, budgets, categories, calendar: settings.calendar, today }) : null),
    [txs, budgets, categories, settings, today],
  );
  if (!view || !settings) return <p className="py-10 text-center text-muted">در حال بارگذاری…</p>;

  const unit = settings.displayUnit;
  const title = `${monthName(settings.calendar, view.month.month)} ${faDigits(view.month.year)}`;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold lg:text-2xl">بودجهٔ {title}</h1>
        <p className="mt-1 text-sm text-muted">
          سقف‌ها ماهانه‌اند و برای ماهِ جاریِ تقویم انتخابی سنجیده می‌شوند؛ هزینهٔ کل ماه (از جمله ردیف‌های آینده) حساب می‌شود.
          {view.futureCount > 0 && <> <span>{`شامل ${faDigits(view.futureCount)} تراکنش آینده`}</span></>}
        </p>
      </div>
      <section role="group" aria-label="سقف کل ماه" className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 max-lg:rounded-xl max-lg:p-3.5">
        <h2 className="text-base font-bold">سقف کل هزینهٔ ماه</h2>
        <BudgetBar row={view.overall} unit={unit} label="مصرف سقف کل" />
        <LimitEditor label="سقف کل ماه" limit={view.overall.limit} unit={unit} save={(v) => setOverallBudget(db, v)} />
      </section>
      <h2 className="text-base font-bold">سقف هر دسته</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {view.categories.map((r) => (
          <section key={r.categoryId} role="group" aria-label={`سقف ${r.name}`} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3">
            <h3 className="flex items-center gap-2 text-sm font-medium">
              <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: r.color }} />
              {r.name}
              {r.archived && <span className="rounded-md bg-bg px-1.5 text-xs text-muted">بایگانی‌شده</span>}
            </h3>
            <BudgetBar row={r} unit={unit} label={`مصرف سقف ${r.name}`} />
            <LimitEditor label={`سقف ${r.name}`} limit={r.limit} unit={unit} save={(v) => setCategoryBudget(db, r.categoryId!, v)} />
          </section>
        ))}
      </div>
    </div>
  );
}
