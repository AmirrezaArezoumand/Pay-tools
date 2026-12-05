import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './button';

export interface ToastOptions { actionLabel?: string; onAction?: () => void; ms?: number }
interface ToastItem extends ToastOptions { key: number; message: string }

const ToastContext = createContext<{ show: (message: string, opts?: ToastOptions) => void } | null>(null);
const DEFAULT_MS = 6000;

// Without the Popover API (old browsers, jsdom) the region is a plain fixed element.
const HAS_POPOVER = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

type PopoverEl = HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const region = useRef<PopoverEl>(null);

  const dismiss = useCallback((key: number) => {
    clearTimeout(timers.current.get(key));
    timers.current.delete(key);
    setItems((cur) => cur.filter((t) => t.key !== key));
  }, []);

  const arm = useCallback((key: number, ms: number) => {
    clearTimeout(timers.current.get(key));
    timers.current.set(key, setTimeout(() => dismiss(key), ms));
  }, [dismiss]);
  const hold = useCallback((key: number) => { clearTimeout(timers.current.get(key)); }, []);

  const show = useCallback((message: string, opts: ToastOptions = {}) => {
    const key = (next.current += 1);
    setItems((cur) => [...cur, { key, message, ...opts }]);
    arm(key, opts.ms ?? DEFAULT_MS);
  }, [arm]);

  useEffect(() => { const t = timers.current; return () => t.forEach(clearTimeout); }, []);

  // The region is a manual popover: it lives in the browser's top layer, so a toast is never hidden
  // behind an open modal dialog's backdrop. Re-showing it moves it above whatever opened last.
  useEffect(() => {
    const el = region.current;
    if (!el) return;
    try { el.hidePopover?.(); } catch { /* not showing yet */ }
    try { el.showPopover?.(); } catch { /* popover API unavailable */ }
  }, [items.length]);

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div
        ref={region}
        popover={HAS_POPOVER ? 'manual' : undefined}
        role="status"
        aria-live="polite"
        aria-label="اعلان‌ها"
        className="pointer-events-none fixed inset-x-0 bottom-4 top-auto z-50 m-0 flex h-auto w-auto max-w-none flex-col items-center gap-2 overflow-visible border-0 bg-transparent p-0 px-4"
      >
        {items.map((t) => (
          <div
            key={t.key}
            className="pointer-events-auto flex items-center gap-3 rounded-xl bg-sidebar px-4 py-3 text-sm text-sidebar-fg shadow-lg"
            // Hovering pauses the countdown; leaving restarts it. (Not on focus: the undo button is focused on purpose, and must not pin the toast forever.)
            onMouseEnter={() => hold(t.key)}
            onMouseLeave={() => arm(t.key, t.ms ?? DEFAULT_MS)}
          >
            <span>{t.message}</span>
            {t.actionLabel && (
              // A row that was just deleted took the focus with it: land on «برگردان» so the keyboard can undo.
              <Button autoFocus size="sm" variant="ghost" className="text-sidebar-fg hover:bg-sidebar-hover" onClick={() => { dismiss(t.key); t.onAction?.(); }}>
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
