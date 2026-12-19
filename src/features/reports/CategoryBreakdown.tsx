import type { ReportModel } from '@/domain/report-model';
import type { TxType } from '@/domain/types';
import { ExpenseDonut } from '@/features/dashboard/ExpenseDonut';

export type CategoryTarget = { categoryId: string; type: TxType };

/** Expense and income split by category — every category, not just the top few; the name opens the matching history. */
export function CategoryBreakdown({ model, onSelect }: { model: ReportModel; onSelect: (t: CategoryTarget) => void }) {
  const block = (type: TxType, title: string, rows: ReportModel['expenseByCategory'], label: string, empty: string) => (
    <section aria-label={title} className="rounded-2xl border border-border bg-card p-4 max-lg:rounded-xl max-lg:p-3">
      <h2 className="mb-3 text-base font-semibold">{title}</h2>
      <ExpenseDonut slices={rows} unit={model.unit} label={label} empty={empty} onSelect={(s) => onSelect({ categoryId: s.categoryId, type })} />
    </section>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {block('expense', 'هزینه به تفکیک دسته', model.expenseByCategory, 'سهم دسته‌ها از هزینه', 'هزینه‌ای در این بازه ثبت نشده')}
      {block('income', 'درآمد به تفکیک دسته', model.incomeByCategory, 'سهم دسته‌ها از درآمد', 'درآمدی در این بازه ثبت نشده')}
    </div>
  );
}
