import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './button';
import { cn } from '@/lib/cn';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}

/** Native <dialog>: focus trap, inert background and Esc come from the browser. */
export function Dialog({ open, onClose, title, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const pressStart = useRef<EventTarget | null>(null); // where the mouse went down: a drag that ends on the backdrop must not close

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.hasAttribute('open')) {
      opener.current = document.activeElement as HTMLElement | null;
      el.showModal();
      // Land on the first field, not on the close button (typing / Enter must go to the form).
      el.querySelector<HTMLElement>('input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])')?.focus();
    } else if (!open && el.hasAttribute('open')) {
      el.close();
      opener.current?.focus();
    }
  }, [open]);

  // Unmount while open (route change): give focus back too.
  useEffect(() => () => opener.current?.focus?.(), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={cn(
        'm-auto w-[min(32rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-border bg-card p-0 text-text shadow-xl backdrop:bg-black/50',
        className,
      )}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { pressStart.current = e.target; }}
      onClick={(e) => {
        const startedOnBackdrop = pressStart.current === null || pressStart.current === ref.current;
        pressStart.current = null;
        if (e.target === ref.current && startedOnBackdrop) onClose();
      }}
    >
      {open && (
        <div className="p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 id={titleId} className="text-lg font-bold">{title}</h2>
            <Button variant="ghost" size="icon" aria-label="بستن" onClick={onClose}><X /></Button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

interface ConfirmProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  /** Label of the button that backs out; «انصراف» unless the question needs a clearer one. */
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({ open, title, message, confirmLabel, cancelLabel = 'انصراف', danger, onConfirm, onClose }: ConfirmProps) {
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <div className="text-sm leading-7">{message}</div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>{cancelLabel}</Button>
        <Button className={danger ? 'bg-expense-solid hover:bg-expense-solid/90' : undefined} onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </Dialog>
  );
}
