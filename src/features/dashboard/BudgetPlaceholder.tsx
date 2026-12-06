import { Link } from 'react-router';

/** Stand-in until the budget feature (Phase 7) exists. */
export function BudgetPlaceholder() {
  return (
    <section role="group" aria-label="بودجهٔ ماه" className="rounded-2xl border border-border bg-card p-5">
      <h2 className="mb-2 text-sm font-medium text-muted">بودجهٔ ماه</h2>
      <p className="text-sm">بودجه‌ای تعریف نشده است</p>
      <Link to="/budget" className="mt-2 inline-block text-sm text-primary hover:underline">تعریف بودجه</Link>
    </section>
  );
}
