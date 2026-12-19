import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

// shadcn/ui-style button, adapted to the project's tokens.
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-fg hover:bg-primary/90 shadow-sm',
        outline: 'border border-border bg-card hover:bg-bg',
        ghost: 'hover:bg-bg',
      },
      size: { md: 'h-10 px-4 max-lg:min-h-[40px]', sm: 'h-8 px-3', icon: 'size-10 max-lg:min-h-[40px] max-lg:min-w-[40px]' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  type,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button';
  // Default to type="button": a button inside a <form> must never submit it by accident.
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...(asChild ? {} : { type: type ?? 'button' })} {...(asChild && type ? { type } : {})} {...props} />;
}
