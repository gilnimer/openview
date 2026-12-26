// Tasks as cards in columns.
import type { Answer } from '@openview/react';
import './board.css';

export type TaskRow = { file: string; title: string; status: string; owner: string | null; due: string | null; late: boolean | null };

export default function Board({ tasks, columns, onOpen }: { tasks: Answer; columns: string[]; onOpen(task: TaskRow): void }) {
  if (tasks.error) return <p className="bad">{tasks.error}</p>;
  const rows = tasks.rows as TaskRow[], other = rows.filter(t => !columns.includes(t.status));
  return <>
    <div className="board">{columns.map(c => {
      const mine = rows.filter(t => t.status === c);
      return <section key={c}>
        <h2>{c} <span>{mine.length}</span></h2>
        {mine.map(t => <button key={t.file} onClick={() => onOpen(t)}>
          <b>{t.title}</b>
          <small>{t.owner ?? 'nobody'} · <span className={t.late ? 'bad' : undefined}>{t.due ?? 'no due date'}{t.late && ', late'}</span></small>
        </button>)}
      </section>;
    })}</div>
    {other.length > 0 && <p className="bad">{other.length} tasks have another status and are not on the board.</p>}
  </>;
}
