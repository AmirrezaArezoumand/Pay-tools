import { useId } from 'react';
import { cn } from '@/lib/cn';

/** A labelled single-choice group (native radios, so arrow keys and screen readers work). */
export function RadioGroup<T extends string>({ label, value, options, onChange, className }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; className?: string;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex flex-wrap gap-2', className)}>
      {options.map((o) => (
        <label key={o.value} className={cn('flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary')}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="accent-primary" />
          {o.label}
        </label>
      ))}
    </div>
  );
}
