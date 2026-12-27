import type { ComponentProps } from 'react';
import { cn } from './cn';

export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return <div data-slot="native-select-wrapper" className="relative w-fit has-[select:disabled]:opacity-50">
    <select data-slot="native-select" className={cn('h-8 w-full min-w-0 appearance-none rounded-md border border-input bg-background px-3 pr-8 text-sm shadow-xs transition-[color,box-shadow] outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none', className)} {...props} />
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"><path d="m6 9 6 6 6-6" /></svg>
  </div>;
}
export function NativeSelectOption({ className, ...props }: ComponentProps<'option'>) {
  return <option data-slot="native-select-option" className={cn('bg-[Canvas] text-[CanvasText]', className)} {...props} />;
}
