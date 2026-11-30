import { useEffect } from 'react';

export function PlaceholderPage({ title }: { title: string }) {
  useEffect(() => {
    document.title = `${title} — حسابداری شخصی`;
  }, [title]);

  return (
    <section>
      <h1 className="mb-4 text-2xl font-bold">{title}</h1>
      <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-muted">
        این بخش در فازهای بعدی ساخته می‌شود.
      </div>
    </section>
  );
}
