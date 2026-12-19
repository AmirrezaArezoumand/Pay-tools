import { Component, useEffect, useState, type ReactNode } from 'react';
import { onDbEvent } from '@/data/db';
import { toDataError } from '@/data/errors';
import { Button } from '@/components/ui/button';

function Banner({ message }: { message: string }) {
  return (
    <div role="alert" className="sticky top-0 z-50 flex items-center justify-center gap-3 bg-expense-solid px-4 py-3 text-sm text-white">
      <span>{message}</span>
      <Button size="sm" variant="outline" className="text-text" onClick={() => window.location.reload()}>تازه‌سازی</Button>
    </div>
  );
}

const STALE = 'برنامه در تب دیگری به‌روز شد. صفحه را تازه کنید.';

class Boundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) { return { error }; }
  render() {
    if (this.state.error === null) return this.props.children;
    const e = toDataError(this.state.error);
    const stale = e.code === 'closed' || e.code === 'version';
    return <Banner message={stale ? STALE : 'خطای غیرمنتظره‌ای رخ داد. صفحه را تازه کنید. داده‌های ذخیره‌شده تغییری نکرده‌اند.'} />;
  }
}

/** Replaces a blank page with a clear banner when the DB was upgraded by another tab. */
export function DbGuard({ children }: { children: ReactNode }) {
  const [stale, setStale] = useState(false);
  useEffect(() => onDbEvent((e) => { if (e === 'versionchange') setStale(true); }), []);
  return (
    <>
      {stale && <Banner message={STALE} />}
      <Boundary>{children}</Boundary>
    </>
  );
}
