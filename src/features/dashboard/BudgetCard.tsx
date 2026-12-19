import { Link } from 'react-router';
import type { BudgetRow, BudgetView } from '@/domain/budget-view';
import type { DisplayUnit } from '@/domain/types';
import { BudgetBar } from '@/features/budget/BudgetBar';

function Row({ row, unit, label, name }: { row: BudgetRow; unit: DisplayUnit; label: string; name: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="flex items-center gap-2 text-sm font-medium">
        {row.categoryId !== null && <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: row.color }} />}
        {name}
      </p>
      <BudgetBar row={row} unit={unit} label={label} />
    </div>
  );
}

/** The month's budget on the dashboard: the overall cap and up to three capped categories closest to their cap. */
export function BudgetCard({ view, unit }: { view: BudgetView; unit: DisplayUnit }) {
  return (
    <section role="group" aria-label="بودجهٔ ماه" className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 max-lg:rounded-xl max-lg:p-3.5">
      <h2 className="text-sm font-medium text-muted">بودجهٔ ماه</h2>
      {!view.hasAny ? (
        <>
          <p className="text-sm">بودجه‌ای تعریف نشده است</p>
          <Link to="/budget" className="text-sm text-primary hover:underline">تعریف بودجه</Link>
        </>
      ) : (
        <>
          {view.overall.limit !== null && <Row row={view.overall} unit={unit} label="مصرف سقف کل" name="کل ماه" />}
          {view.attention.map((r) => <Row key={r.categoryId} row={r} unit={unit} label={`مصرف سقف ${r.name}`} name={r.name} />)}
          <Link to="/budget" className="text-sm text-primary hover:underline">مدیریت بودجه</Link>
        </>
      )}
    </section>
  );
}
