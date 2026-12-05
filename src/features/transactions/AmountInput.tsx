import { useLayoutEffect, useRef } from 'react';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { formatAmountText } from '@/lib/amount-format';

const SIGNIFICANT = /[\d۰-۹٠-٩.٫]/;
const countSignificant = (s: string) => [...s].filter((c) => SIGNIFICANT.test(c)).length;

/** Index in `formatted` after `n` significant characters, so the caret doesn't jump when ٬ is inserted. */
function caretFor(formatted: string, n: number): number {
  if (n === 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (SIGNIFICANT.test(formatted[i]!)) seen += 1;
    if (seen === n) return i + 1;
  }
  return formatted.length;
}

interface Props {
  label: string;
  value: string;
  onChange: (text: string) => void;
  decimals: number;
  error?: string;
  hint?: string;
  suffix?: string;
}

export function AmountInput({ label, value, onChange, decimals, error, hint, suffix }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (caret.current !== null && ref.current && document.activeElement === ref.current) {
      ref.current.setSelectionRange(caret.current, caret.current);
    }
    caret.current = null;
  }, [value]);

  return (
    <Field label={label} error={error} hint={hint}>
      {(p) => (
        <div className="relative">
          <Input
            {...p}
            ref={ref}
            dir="ltr"
            inputMode="decimal"
            autoComplete="off"
            // The input is LTR (digits) inside an RTL page; the suffix sits on its physical left edge, where LTR text starts.
            className={suffix ? 'pl-16 text-start' : 'text-start'}
            value={value}
            onChange={(e) => {
              const raw = e.target.value;
              const pos = e.target.selectionStart ?? raw.length;
              const next = formatAmountText(raw, decimals);
              caret.current = next === raw ? pos : caretFor(next, countSignificant(raw.slice(0, pos)));
              onChange(next);
            }}
          />
          {suffix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
        </div>
      )}
    </Field>
  );
}
