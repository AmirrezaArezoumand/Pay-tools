import { useId, type ReactNode } from 'react';

export interface FieldControlProps {
  id: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
}

/** Label + control + error/hint, wired for screen readers. The control receives its ARIA props. */
export function Field({ label, error, hint, children }: {
  label: string; error?: string; hint?: string; children: (p: FieldControlProps) => ReactNode;
}) {
  const id = useId();
  const msgId = `${id}-msg`;
  const props: FieldControlProps = { id, ...(error ? { 'aria-invalid': true as const } : {}), ...(error || hint ? { 'aria-describedby': msgId } : {}) };
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children(props)}
      {(error || hint) && (
        <p id={msgId} className={error ? 'text-xs text-expense' : 'text-xs text-muted'}>{error ?? hint}</p>
      )}
    </div>
  );
}
