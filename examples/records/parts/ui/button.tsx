import type { ComponentProps } from 'react';
import { cn } from './cn';

export function Button({ className, ...props }: ComponentProps<'button'>) {
  return <button data-slot="button" className={cn('inline-flex h-8 shrink-0 items-center justify-center rounded-md border border-input bg-background px-3 text-sm font-medium shadow-xs transition-[color,box-shadow] outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50', className)} {...props} />;
}
