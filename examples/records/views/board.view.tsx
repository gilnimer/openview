// The office move: its tasks by status. Click one to open it.
import { useState } from 'react';
import { defineView, open, sql, today, useQuery } from '@openview/react';
import { markdown } from '@openview/markdown';
import Board from '../parts/board';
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
  return <main className="page">
    <header>
      <h1>Office move</h1>
      <select value={person} onChange={e => setPerson(e.target.value)} aria-label="Person">
        <option value="">Everyone</option>
        {people.rows.map(p => <option key={p.file} value={p.file}>{p.name}</option>)}
      </select>
    </header>
    <Board tasks={tasks} columns={['to-do', 'doing', 'done']} onOpen={t => open(Task, { file: t.file })} />
  </main>;
});
