// What a view imports. Each function here only talks to the engine: a view reads no file by itself.
import * as React from 'react';
import { ask, onChange, send, settled } from './channel.ts';

export type Row = Record<string, any>;
export type Question = { sql: string; values: Record<string, unknown> };
export type Answer<R = Row> = { rows: R[]; loading: boolean; error: string | null };
/** What a reader's function returns: what to read, not the rows. */
export type Source = { reader: string; call: string; args: unknown[] };
export type Declaration<P> = {
  title: string;
  /** a name for the questions → where its rows come from */
  sources?: Record<string, Source>;
  /** what the view must be given, each with a few words that say what it is */
  needs?: { [K in keyof P]?: string };
};
export type View<P> = React.FC<P> & { openview: { file: string } };

const Here = React.createContext('');

/** Makes a view. The declaration is written out in full, because the engine reads it before the view runs. */
export function defineView<P extends object = {}>(_declaration: Declaration<P>, Draw: React.ComponentType<P>): View<P> {
  const view = ((props: P) => <Here.Provider value={view.openview.file}><Draw {...props} /></Here.Provider>) as View<P>;
  view.openview = { file: '' };   // the frame says which file it is
  return view;
}

/** A question. Each ${value} is given apart from the text, so a value is never read as SQL. */
export function sql(text: TemplateStringsArray, ...values: unknown[]): Question {
  const out: Question = { sql: text[0], values: {} };
  const add = (v: unknown) => { const k = `v${Object.keys(out.values).length + 1}`; out.values[k] = v; return '$' + k; };
  values.forEach((v, i) => {
    const q = v as Question;
    if (v && typeof v === 'object' && 'sql' in v && 'values' in v) out.sql += q.sql.replace(/\$(v\d+)\b/g, (_, k) => add(q.values[k]));
    else out.sql += add(v);
    out.sql += text[i + 1];
  });
  return out;
}

/** Asks a question of the sources that this view names. It asks again when a file or a value changes. */
export function useQuery<R = Row>(question: Question): Answer<R> {
  const view = React.useContext(Here), key = JSON.stringify([view, question]);
  const [got, set] = React.useState<{ key: string; rows: R[]; error: string | null }>({ key: '', rows: [], error: null });
  const [change, again] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => onChange(again), []);
  React.useEffect(() => {
    let live = true;
    ask({ view, sql: question.sql, values: question.values }).then(
      rows => { if (live) set({ key, rows: rows as R[], error: null }); },
      (e: Error) => { if (live) set({ key, rows: [], error: e.message }); }).finally(settled);
    return () => { live = false; };
  }, [key, change]);
  return { rows: got.rows, error: got.error, loading: got.key !== key };
}

/** Asks the software to open a view that this file imports, with what that view needs. */
export function open<P extends object>(view: View<P>, given: P) { send({ is: 'open', view: view.openview.file, values: given }); }

/** Today, as 2026-03-05, where the reader is. */
export function today(): string { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); }
