// The tasks of the office move, as records of a dreamteamer project. You can change who does a task and how far it is.
import { defineView, sql, useQuery, useWriter } from '@openview/react';
import { markdown } from '@openview/markdown';
import { dreamteamer } from '@openview/dreamteamer';
import '../parts/board.css';
import '../parts/tasks.css';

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
  if (tasks.error || people.error) return <p className="bad">{tasks.error ?? people.error}</p>;
  const set = (file: string, field: string, from: string | null, to: string) => change.mutate(file, { [field]: { from, to: to || null } });
  return <main className="page">
    <header><h1>Tasks of the move</h1></header>
    <table>
      <thead><tr><th>Task</th><th>Status</th><th>Who</th><th>Due</th></tr></thead>
      <tbody>{tasks.rows.map(t => <tr key={t.file}>
        <td>{t.title}</td>
        <td><select aria-label={`Status of ${t.title}`} disabled={!change.ready} title={change.why ?? undefined} value={t.status} onChange={e => set(t.file, 'status', t.status, e.target.value)}>
          {['to-do', 'doing', 'done'].map(s => <option key={s}>{s}</option>)}
        </select></td>
        <td><select aria-label={`Who does ${t.title}`} disabled={!change.ready} title={change.why ?? undefined} value={t.owner ?? ''} onChange={e => set(t.file, 'owner', t.owner, e.target.value)}>
          <option value="">nobody</option>
          {people.rows.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></td>
        <td>{t.due ?? 'no due date'}</td>
      </tr>)}</tbody>
    </table>
    {change.why && <p className="quiet">{change.why}</p>}
  </main>;
});
