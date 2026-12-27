// What a view imports. Each function here only talks to the engine: a view reads no file by itself.
import * as React from 'react';
import { ask, onChange, request, send, settled } from './channel.ts';

export type Row = Record<string, any>;
export type Question = { sql: string; values: Record<string, unknown> };
export type Answer<R = Row> = { rows: R[]; loading: boolean; error: string | null };
/** What a reader's function returns: what to read, not the rows. */
export type ReaderCall = { reader: string; call: string; args: unknown[] };
/** What a writer's function returns: where to write, and with what. */
export type WriterCall = { writer: string; call: string; args: unknown[] };
export type Declaration<P> = {
  title: string;
  /** a name for the questions → where its rows come from */
  readers?: Record<string, ReaderCall>;
  /** a name → what can change files. A view without `writers` only reads */
  writers?: Record<string, WriterCall>;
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

/** Asks a question of what this view names in `readers`. It asks again when a file or a value changes. */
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

const KINDS: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav' };
/** A file as an address for <img>, <video> or <audio>. The file must be in the column `file` of a reader that this view
 *  names. null asks for nothing. It is read again when files change. */
export function useFile(file: string | null | undefined): { url: string | null; loading: boolean; error: string | null } {
  const view = React.useContext(Here);
  const [got, set] = React.useState<{ file: string; url: string | null; error: string | null } | null>(null);
  const [change, again] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => onChange(again), []);
  React.useEffect(() => {
    if (!file) return;
    let live = true;
    request<Uint8Array<ArrayBuffer>>({ is: 'file', view, file }).then(
      b => { if (live) set({ file, url: URL.createObjectURL(new Blob([b], { type: KINDS[file.split('.').pop()!.toLowerCase()] })), error: null }); },
      (e: Error) => { if (live) set({ file, url: null, error: e.message }); });
    return () => { live = false; };
  }, [view, file, change]);
  React.useEffect(() => () => { if (got?.url) URL.revokeObjectURL(got.url); }, [got?.url]);
  const mine = got?.file === file ? got : null;
  return { url: mine?.url ?? null, loading: !!file && !mine, error: mine?.error ?? null };
}

/** New values for one file: for each field, the value that the view shows now, and the new one. An empty field is null. */
export type Change = Record<string, { from: unknown; to: unknown }>;
/** The fields of a new file. One that is null stays empty. */
export type Fields = Record<string, unknown>;
export type Writer = {
  /** false while it is not known yet, while a change is being written, and when it cannot write */
  ready: boolean;
  /** why it is not ready, as a sentence for a person */
  why: string | null;
  /** Writes the whole change or nothing. It never throws: the engine shows a refusal, and `says` has its words. The
   *  view does not change its own rows: they are read again from the files */
  mutate(file: string, change: Change): Promise<{ done: true } | { done: false; says: string }>;
  /** Makes a new file, or nothing. The writer chooses its name: `file` is its path, as a reader gives it. A person allows
   *  this apart from changes. It never throws, like `mutate`, and the new row comes from the files */
  create(fields: Fields): Promise<{ done: true; file: string } | { done: false; says: string }>;
};
/** One of the `writers` that this view names. */
export function useWriter(name: string): Writer {
  const view = React.useContext(Here);
  const [is, set] = React.useState<{ ready: boolean; why: string | null }>({ ready: false, why: 'Looking if this can change' });
  const live = React.useRef(true);
  const look = React.useCallback(() => request({ is: 'ready', view, writer: name }).then(
    () => { if (live.current) set({ ready: true, why: null }); },
    (e: Error) => { if (live.current) set({ ready: false, why: e.message }); }), [view, name]);
  React.useEffect(() => { live.current = true; look(); return () => { live.current = false; }; }, [look]);
  const mutate = React.useCallback<Writer['mutate']>(async (file, change) => {
    set({ ready: false, why: 'Writing the change' });
    try { await request({ is: 'mutate', view, writer: name, file, change }); return { done: true }; }
    catch (e: any) { return { done: false, says: e.message }; }
    finally { look(); }
  }, [view, name, look]);
  const create = React.useCallback<Writer['create']>(async fields => {
    set({ ready: false, why: 'Making the file' });
    try { return { done: true, file: await request({ is: 'create', view, writer: name, fields }) }; }
    catch (e: any) { return { done: false, says: e.message }; }
    finally { look(); }
  }, [view, name, look]);
  return { ...is, mutate, create };
}

/** Asks the software to open a view that this file imports, with what that view needs. */
export function open<P extends object>(view: View<P>, given: P) { send({ is: 'open', view: view.openview.file, values: given }); }

/** A better title for the tab or the window while this shows, such as the name of the thing that is open. null gives the
 *  title of the declaration. Only the view that was opened names its tab: from a view inside it, this does nothing. */
export function useTitle(title: string | null | undefined) {
  const view = React.useContext(Here);
  React.useEffect(() => { send({ is: 'title', view, title: title ?? null }); }, [view, title]);
}

/** The software that shows this view: vscode, chrome or page. CSS has it too: [data-host=vscode]. Use it to leave out what
 *  that software already shows, such as a menu. Facts stay the same everywhere. */
export function host(): string { return (globalThis as any).openview.host; }

/** Today, as 2026-03-05, where the reader is. */
export function today(): string { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); }
