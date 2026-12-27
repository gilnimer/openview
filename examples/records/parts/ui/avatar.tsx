import type { ComponentProps } from 'react';
import { cn } from './cn';

export function Avatar({ className, ...props }: ComponentProps<'span'>) {
  return <span data-slot="avatar" className={cn('flex size-6 shrink-0 overflow-hidden rounded-full select-none', className)} {...props} />;
}
export function AvatarFallback({ className, ...props }: ComponentProps<'span'>) {
  return <span data-slot="avatar-fallback" className={cn('flex size-full items-center justify-center rounded-full bg-foreground/8 text-[10px] font-medium text-muted-foreground', className)} {...props} />;
}
