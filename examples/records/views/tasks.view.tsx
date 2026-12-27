// The tasks of the office move, as records of a dreamteamer project. You can change who does a task and how far it is, and
// add a task.
import { useState } from 'react';
import { defineView, sql, useQuery, useWriter } from '@openview/react';
import { markdown } from '@openview/markdown';
import { dreamteamer } from '@openview/dreamteamer';
import { Page, Problem, STATUSES } from '../parts/page';
import { Button } from '../parts/ui/button';
import { Card } from '../parts/ui/card';
import { Input } from '../parts/ui/input';
import { NativeSelect, NativeSelectOption } from '../parts/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../parts/ui/table';

export default defineView({
  title: 'Tasks of the move',
  readers: {
    tasks: markdown('../data/tasks', { ending: '.task.md' }),
    people: markdown('../data/people', { ending: '.person.md' }),
  },
  writers: {
    tasks: dreamteamer('../data/tasks'),
  },
}, function Tasks() {
  const tasks = useQuery(sql`SELECT file, title, status, owner, due FROM tasks ORDER BY due NULLS LAST`);
  const people = useQuery(sql`SELECT 'people/' || replace(parse_filename(file), '.person.md', '') AS id, name FROM people ORDER BY name`);
  const change = useWriter('tasks');
  const [title, setTitle] = useState('');
  if (tasks.error || people.error) return <Problem>{tasks.error ?? people.error}</Problem>;
  const set = (file: string, field: string, from: string | null, to: string) => change.mutate(file, { [field]: { from, to: to || null } });
  const off = { disabled: !change.ready, title: change.why ?? undefined };
  const can = change.ready && !!title.trim();
  const add = async () => { if ((await change.create({ title: title.trim() })).done) setTitle(''); };
  return <Page title="Tasks of the move" about={change.why ?? 'A change here is written to the file of the task.'}
    beside={<div className="flex gap-2">
      <Input aria-label="A new task" placeholder="A new task" value={title} onChange={e => setTitle(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && can) add(); }} />
      <Button disabled={!can} title={change.why ?? undefined} onClick={add}>Add</Button>
    </div>}>
    <Card className="overflow-hidden"><Table>
      <TableHeader><TableRow><TableHead>Task</TableHead><TableHead>Status</TableHead><TableHead>Who</TableHead><TableHead>Due</TableHead></TableRow></TableHeader>
      <TableBody>{tasks.rows.map(t => <TableRow key={t.file}>
        <TableCell className="font-medium">{t.title}</TableCell>
        <TableCell><NativeSelect aria-label={`Status of ${t.title}`} {...off} value={t.status} onChange={e => set(t.file, 'status', t.status, e.target.value)}>
          {STATUSES.map(s => <NativeSelectOption key={s}>{s}</NativeSelectOption>)}
        </NativeSelect></TableCell>
        <TableCell><NativeSelect aria-label={`Who does ${t.title}`} {...off} value={t.owner ?? ''} onChange={e => set(t.file, 'owner', t.owner, e.target.value)}>
          <NativeSelectOption value="">nobody</NativeSelectOption>
          {people.rows.map(p => <NativeSelectOption key={p.id} value={p.id}>{p.name}</NativeSelectOption>)}
        </NativeSelect></TableCell>
        <TableCell className="text-muted-foreground tabular-nums">{t.due ?? 'no due date'}</TableCell>
      </TableRow>)}</TableBody>
    </Table></Card>
  </Page>;
});
