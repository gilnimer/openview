// One task of the office move.
import { defineView, sql, useQuery, useTitle } from '@openview/react';
import { markdown } from '@openview/markdown';
import '../parts/board.css';

export default defineView({
  title: 'Task',
  readers: { tasks: markdown('../data/tasks', { ending: '.task.md', body: true }) },
  needs: { file: 'the file of a task' },
}, function Task({ file }: { file: string }) {
  const { rows: [task], loading, error } = useQuery(sql`SELECT title, status, owner, due, body FROM tasks WHERE file = ${file}`);
  useTitle(task?.title);
  if (error) return <p className="bad">{error}</p>;
  if (loading) return null;
  if (!task) return <p className="bad">There is no task {file}.</p>;
  return <main className="page">
    <h1>{task.title}</h1>
    <p className="quiet">{task.status} · {task.owner?.replace('people/', '') ?? 'nobody'} · {task.due ?? 'no due date'}</p>
    <p>{task.body}</p>
  </main>;
});
