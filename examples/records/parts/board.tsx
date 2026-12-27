// Tasks as cards in columns.
import type { Answer } from '@openview/react';
import { Dot, Person, Problem } from './page';
import { Badge } from './ui/badge';
import { Card, CardContent } from './ui/card';

export type TaskRow = { file: string; title: string; status: string; owner: string | null; due: string | null; late: boolean | null };

export default function Board({ tasks, columns, onOpen }: { tasks: Answer; columns: string[]; onOpen(task: TaskRow): void }) {
  if (tasks.error) return <Problem>{tasks.error}</Problem>;
  const rows = tasks.rows as TaskRow[], other = rows.filter(t => !columns.includes(t.status));
  return <>
    <div className="grid grid-cols-3 items-start gap-4">{columns.map(c => {
      const mine = rows.filter(t => t.status === c);
      return <section key={c} className="flex flex-col gap-2 rounded-xl bg-muted p-2">
        <h2 className="flex items-center gap-2 px-2 py-1 text-sm font-medium"><Dot status={c} />{c} <Badge className="ml-auto">{mine.length}</Badge></h2>
        {mine.map(t => <Card key={t.file} className="relative transition-shadow hover:shadow-md has-focus-visible:border-ring">
          <CardContent className="gap-3 p-3">
            {/* the button covers the whole card */}
            <button className="cursor-pointer text-left text-sm font-medium outline-none after:absolute after:inset-0" onClick={() => onOpen(t)}>{t.title}</button>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <Person name={t.owner} />
              {t.late ? <Badge variant="destructive">{t.due}, late</Badge> : <span className="text-muted-foreground tabular-nums">{t.due ?? 'no due date'}</span>}
            </div>
          </CardContent>
        </Card>)}
      </section>;
    })}</div>
    {other.length > 0 && <Problem>{other.length} tasks have another status and are not on the board.</Problem>}
  </>;
}
