import type { ComponentProps } from 'react';
import { cn } from './cn';

const VARIANTS = {
  secondary: 'border-transparent bg-foreground/8 text-foreground',
  outline: 'border-border text-foreground',
  destructive: 'border-transparent bg-destructive/12 text-destructive',
};
export function Badge({ className, variant = 'secondary', ...props }: ComponentProps<'span'> & { variant?: keyof typeof VARIANTS }) {
  return <span data-slot="badge" className={cn('inline-flex w-fit shrink-0 items-center justify-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap tabular-nums', VARIANTS[variant], className)} {...props} />;
}
