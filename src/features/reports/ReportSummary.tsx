import { Money } from '@/components/common/Money';
import { faDigits } from '@/domain/periods';
import type { ReportModel } from '@/domain/report-model';
import { KpiCard } from '@/features/dashboard/KpiCard';

export function ReportSummary({ model }: { model: ReportModel }) {
  const { summary: s, unit, futureCount } = model;
  return (
    <section aria-label="خلاصهٔ گزارش" className="space-y-2">
      <p className="text-sm text-muted">{unit === 'toman' ? 'مبالغ به تومان' : 'مبالغ به ریال'}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard title="درآمد" subtitle={`${faDigits(s.incomeCount)} تراکنش`}>
          <Money rial={s.income} unit={unit} tone="income" className="text-xl font-bold lg:text-2xl" />
        </KpiCard>
        <KpiCard title="هزینه" subtitle={`${faDigits(s.expenseCount)} تراکنش`}>
          <Money rial={s.expense} unit={unit} tone="expense" className="text-xl font-bold lg:text-2xl" />
        </KpiCard>
        <KpiCard title="خالص">
          <Money rial={s.net} unit={unit} sign tone={s.net > 0 ? 'income' : s.net < 0 ? 'expense' : 'neutral'} className="text-xl font-bold lg:text-2xl" />
        </KpiCard>
      </div>
      {futureCount > 0 && <p className="text-xs text-muted">شامل {faDigits(futureCount)} تراکنش آینده</p>}
    </section>
  );
}
