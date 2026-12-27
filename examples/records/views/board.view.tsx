// The office move: its tasks by status. Click one to open it.
import { useState } from 'react';
import { defineView, open, sql, today, useQuery } from '@openview/react';
import { markdown } from '@openview/markdown';
import Board from '../parts/board';
import { Page, STATUSES } from '../parts/page';
import { NativeSelect, NativeSelectOption } from '../parts/ui/native-select';
import Task from './task.view';

export default defineView({
  title: 'Office move',
  readers: {
    tasks: markdown('../data/tasks', { ending: '.task.md' }),
    people: markdown('../data/people', { ending: '.person.md' }),
  },
}, function OfficeMove() {
  const [person, setPerson] = useState('');
  const people = useQuery(sql`SELECT file, name FROM people ORDER BY name`);
  const tasks = useQuery(sql`
    SELECT t.file, t.title, t.status, t.due, p.name AS owner,
           t.status <> 'done' AND t.due < ${today()}::DATE AS late
    FROM tasks t LEFT JOIN people p ON p.file LIKE '%/' || t.owner || '.person.md'
    WHERE ${person} = '' OR p.file = ${person}
    ORDER BY t.due NULLS LAST`);
  return <Page title="Office move" about="Each card is a Markdown file." beside={
    <NativeSelect value={person} onChange={e => setPerson(e.target.value)} aria-label="Person">
      <NativeSelectOption value="">Everyone</NativeSelectOption>
      {people.rows.map(p => <NativeSelectOption key={p.file} value={p.file}>{p.name}</NativeSelectOption>)}
    </NativeSelect>
  }>
    <Board tasks={tasks} columns={STATUSES} onOpen={t => open(Task, { file: t.file })} />
  </Page>;
});
