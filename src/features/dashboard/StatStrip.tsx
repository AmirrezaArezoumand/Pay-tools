import type { ReactNode } from 'react';

export function StatStrip({ title, items }: { title: string; items: { label: string; value: ReactNode }[] }) {
  return (
    <section role="group" aria-label={title} className="rounded-2xl border border-border bg-card p-5 max-lg:rounded-xl max-lg:p-3.5">
      <h2 className="mb-3 text-sm font-medium text-muted">{title}</h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((it) => (
          <div key={it.label}>
            <dt className="text-xs text-muted">{it.label}</dt>
            <dd className="font-semibold">{it.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
