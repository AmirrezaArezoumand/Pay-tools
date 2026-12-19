import { Plus } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Money } from '@/components/common/Money';
import { Button } from '@/components/ui/button';
import { useBudgets, useCategories, useSettings, useTransactions } from '@/data/hooks/queries';
import { buildBudgetView } from '@/domain/budget-view';
import { buildDashboardModel } from '@/domain/dashboard-model';
import { faDigits, monthName } from '@/domain/periods';
import { useToday } from '@/lib/today';
import { useUiStore } from '@/stores/ui.store';
import { BackupReminder } from '@/features/backup/BackupReminder';
import { KpiCard } from './KpiCard';
import { BudgetCard } from './BudgetCard';
import { ExpenseDonut } from './ExpenseDonut';
import { QuickReport } from './QuickReport';
import { RecentTransactions } from './RecentTransactions';
import { Sparkline } from './Sparkline';
import { StatStrip } from './StatStrip';
import { TrendChart } from './TrendChart';

export function DashboardPage() {
  const txs = useTransactions();
  const categories = useCategories({ includeArchived: true });
  const settings = useSettings();
  const budgets = useBudgets();
  const today = useToday();

  useEffect(() => { document.title = 'داشبورد — حسابداری شخصی'; }, []);

  // Rebuilt only when the data, the settings or the date change — not on every keystroke elsewhere.
  const model = useMemo(
    () => (txs && categories && settings
      ? buildDashboardModel({ txs, categories, initialBalance: settings.initialBalance, calendar: settings.calendar, today })
      : null),
    [txs, categories, settings, today],
  );

  const budgetView = useMemo(
    () => (txs && categories && settings && budgets ? buildBudgetView({ txs, budgets, categories, calendar: settings.calendar, today }) : null),
    [txs, categories, settings, budgets, today],
  );

  if (!model || !settings || !budgetView) return <p className="py-10 text-center text-muted">در حال بارگذاری…</p>;

  const cal = settings.calendar;
  const unit = settings.displayUnit;
  const m = (rial: number, tone?: 'income' | 'expense') => <Money rial={rial} unit={unit} tone={tone} />;

  if (model.isEmpty) {
    return (
      <section>
        <h1 className="mb-3 text-xl font-bold lg:mb-4 lg:text-2xl">داشبورد</h1>
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card p-10 text-center">
          <p className="text-muted">هنوز تراکنشی ثبت نشده</p>
          <Button onClick={() => useUiStore.getState().openAddTransaction()}><Plus aria-hidden />ثبت اولین تراکنش</Button>
        </div>
      </section>
    );
  }

  const monthLabel = `${monthName(cal, model.month.month)} ${faDigits(model.month.year)}`;
  const { stats } = model.year;

  return (
    <section className="flex flex-col gap-3 lg:gap-4">
      <div>
        <h1 className="text-xl font-bold lg:text-2xl">داشبورد</h1>
        <p className="text-sm text-muted">{unit === 'toman' ? 'مبالغ به تومان' : 'مبالغ به ریال'}</p>
      </div>

      <BackupReminder />

      <div className="grid gap-3 lg:gap-4 md:grid-cols-3">
        <KpiCard title="درآمد ماه" subtitle={monthLabel} changePct={model.month.incomeChangePct}>
          {m(model.month.summary.income, 'income')}
        </KpiCard>
        <KpiCard title="هزینه ماه" subtitle={monthLabel} changePct={model.month.expenseChangePct} goodWhenUp={false}>
          {m(model.month.summary.expense, 'expense')}
        </KpiCard>
        <KpiCard
          title="موجودی کل"
          footer={<Sparkline values={model.balance.monthEnds.map((x) => x.value)} label="روند موجودی پایان ماه در ۶ ماه اخیر" />}
        >
          {m(model.balance.total)}
        </KpiCard>
      </div>
      {model.month.futureCount > 0 && (
        <p className="-mt-2 text-xs text-muted">شامل {faDigits(model.month.futureCount)} تراکنش آینده</p>
      )}

      <div className="grid gap-3 lg:gap-4 lg:grid-cols-2">
        <section aria-labelledby="trend-h" className="rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3">
          <h2 id="trend-h" className="mb-3 text-base font-semibold">درآمد و هزینهٔ ۶ ماه اخیر</h2>
          <TrendChart trend={model.trend} unit={unit} />
        </section>
        <section aria-labelledby="donut-h" className="rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3">
          <h2 id="donut-h" className="mb-3 text-base font-semibold">سهم دسته‌ها از هزینهٔ {monthLabel}</h2>
          <ExpenseDonut slices={model.expenseDonut} unit={unit} />
        </section>
      </div>

      <div className="grid gap-3 lg:gap-4 md:grid-cols-2">
        <StatStrip
          title="امروز"
          items={[
            { label: 'درآمد', value: m(model.day.income, 'income') },
            { label: 'هزینه', value: m(model.day.expense, 'expense') },
            { label: 'خالص', value: <Money rial={model.day.net} unit={unit} sign /> },
          ]}
        />
        <StatStrip
          title={`امسال ${faDigits(model.year.year)}`}
          items={[
            { label: 'درآمد', value: m(model.year.summary.income, 'income') },
            { label: 'هزینه', value: m(model.year.summary.expense, 'expense') },
            { label: 'خالص', value: <Money rial={model.year.summary.net} unit={unit} sign /> },
            { label: 'بیشترین درآمد', value: stats.maxIncomeIndex === null ? '—' : monthName(cal, stats.maxIncomeIndex + 1) },
            { label: 'میانگین ماهانهٔ درآمد', value: m(stats.avgIncome, 'income') },
            { label: 'میانگین ماهانهٔ هزینه', value: m(stats.avgExpense, 'expense') },
          ]}
        />
      </div>

      <div className="grid gap-3 lg:gap-4 lg:grid-cols-2">
        <RecentTransactions rows={model.recent} categories={categories!} unit={unit} calendar={cal} today={today} />
        <div className="flex flex-col gap-3 lg:gap-4">
          <QuickReport txs={txs!} categories={categories!} calendar={cal} unit={unit} today={today} />
          <BudgetCard view={budgetView} unit={unit} />
        </div>
      </div>
    </section>
  );
}
