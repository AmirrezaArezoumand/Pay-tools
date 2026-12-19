import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

const base =
  'w-full rounded-xl border border-border bg-card px-3 text-sm text-text placeholder:text-muted aria-[invalid=true]:border-expense disabled:opacity-50';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(base, 'h-10 max-lg:min-h-[40px]', className)} {...props} />;
}
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(base, 'min-h-20 py-2', className)} {...props} />;
}
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(base, 'h-10 max-lg:min-h-[40px]', className)} {...props} />;
}
