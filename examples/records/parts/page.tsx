// What every view of the example has: a page with a title, a person, and the colour of a status.
import type { ReactNode } from 'react';
import { Avatar, AvatarFallback } from './ui/avatar';
import { cn } from './ui/cn';
import './ui/styles.css';

export const STATUSES = ['to-do', 'doing', 'done'];
const COLOURS: Record<string, string> = { 'to-do': 'bg-muted-foreground', doing: 'bg-warning', done: 'bg-success' };

export function Page({ title, about, beside, children }: { title: string; about?: ReactNode; beside?: ReactNode; children: ReactNode }) {
  return <main className="flex flex-col gap-6 p-6">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {about && <p className="text-sm text-muted-foreground">{about}</p>}
      </div>
      {beside}
    </header>
    {children}
  </main>;
}
export const Dot = ({ status }: { status: string }) => <span className={cn('size-2 shrink-0 rounded-full', COLOURS[status] ?? 'bg-destructive')} />;
export const Problem = ({ children }: { children: ReactNode }) => <p className="p-6 text-sm text-destructive">{children}</p>;
export function Person({ name }: { name: string | null }) {
  if (!name) return <span className="text-muted-foreground">nobody</span>;
  return <span className="flex items-center gap-2 text-muted-foreground">
    <Avatar aria-hidden="true"><AvatarFallback>{name.split(' ').map(w => w[0]).join('').slice(0, 2)}</AvatarFallback></Avatar>{name}
  </span>;
}
