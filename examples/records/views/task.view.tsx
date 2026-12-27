// One task of the office move.
import { defineView, sql, useQuery, useTitle } from '@openview/react';
import { markdown } from '@openview/markdown';
import { Dot, Page, Problem } from '../parts/page';
import { Badge } from '../parts/ui/badge';
import { Card, CardContent } from '../parts/ui/card';

export default defineView({
  title: 'Task',
  readers: { tasks: markdown('../data/tasks', { ending: '.task.md', body: true }) },
  needs: { file: 'the file of a task' },
}, function Task({ file }: { file: string }) {
  const { rows: [task], loading, error } = useQuery(sql`SELECT title, status, owner, due, body FROM tasks WHERE file = ${file}`);
  useTitle(task?.title);
  if (error) return <Problem>{error}</Problem>;
  if (loading) return null;
  if (!task) return <Problem>There is no task {file}.</Problem>;
  return <Page title={task.title}>
    <div className="flex flex-wrap gap-2">
      <Badge variant="outline"><Dot status={task.status} />{task.status}</Badge>
      <Badge variant="outline">{task.owner?.replace('people/', '') ?? 'nobody'}</Badge>
      <Badge variant="outline">{task.due ?? 'no due date'}</Badge>
    </div>
    <Card><CardContent className="p-4 text-sm leading-relaxed whitespace-pre-line">{task.body}</CardContent></Card>
  </Page>;
});
