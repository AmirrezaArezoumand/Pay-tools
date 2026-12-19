import { useEffect } from 'react';

export function PlaceholderPage({ title }: { title: string }) {
  useEffect(() => {
    document.title = `${title} — حسابداری شخصی`;
  }, [title]);

  return (
    <section>
      <h1 className="mb-3 text-xl font-bold lg:mb-4 lg:text-2xl">{title}</h1>
      <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-muted">
        این بخش در فازهای بعدی ساخته می‌شود.
      </div>
    </section>
  );
}
