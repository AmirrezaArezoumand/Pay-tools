import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './button';

export interface ToastOptions { actionLabel?: string; onAction?: () => void; ms?: number }
interface ToastItem extends ToastOptions { key: number; message: string }

const ToastContext = createContext<{ show: (message: string, opts?: ToastOptions) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((key: number) => {
    clearTimeout(timers.current.get(key));
    timers.current.delete(key);
    setItems((cur) => cur.filter((t) => t.key !== key));
  }, []);

  const show = useCallback((message: string, opts: ToastOptions = {}) => {
    const key = (next.current += 1);
    setItems((cur) => [...cur, { key, message, ...opts }]);
    timers.current.set(key, setTimeout(() => dismiss(key), opts.ms ?? 6000));
  }, [dismiss]);

  useEffect(() => { const t = timers.current; return () => t.forEach(clearTimeout); }, []);

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <div key={t.key} role="status" className="pointer-events-auto flex items-center gap-3 rounded-xl bg-sidebar px-4 py-3 text-sm text-sidebar-fg shadow-lg">
            <span>{t.message}</span>
            {t.actionLabel && (
              <Button size="sm" variant="ghost" className="text-sidebar-fg hover:bg-sidebar-hover" onClick={() => { dismiss(t.key); t.onAction?.(); }}>
                {t.actionLabel}
              </Button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
