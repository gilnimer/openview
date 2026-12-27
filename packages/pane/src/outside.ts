// Outside the page: gives it the files of this software, and hears what the view asks for.
import type { Files, Look, Programs, State } from '@openview/engine';
import type { Assets, FromPage, Port, ToPage } from './messages.ts';

export type OutsideOptions = {
  port: Port; file: string; values?: Record<string, unknown>; files: Files; look?: Look; assets?: Assets;
  /** the programs of the readers, for a page that names them */
  programs?: Programs;
  /** for each writer of the page, what does its work here; it rejects with a sentence when it refuses */
  writers?: Record<string, (message: any) => Promise<unknown>>;
  /** what a person allowed before, and what to keep when they allow more */
  allowed?(): string[]; onAllow?(what: string): void;
  onOpen(view: { file: string; values: Record<string, unknown> }): void;
  onState?(state: State): void;
};

export function servePane({ port, file, values = {}, files, look, assets, programs = {}, writers = {}, allowed, onAllow, onOpen, onState }: OutsideOptions) {
  const send = (m: ToPage) => port.send(m);
  let stop: (() => void) | undefined;
  const answer = (id: number, p: Promise<unknown>) => p.then(value => send({ pane: 1, is: 'answer', id, value }), e => send({ pane: 1, is: 'answer', id, failed: String(e.message ?? e) }));
  port.hear((m: FromPage) => {
    if (m?.pane !== 1) return;
    if (m.is === 'ready') { send({ pane: 1, is: 'open', file, values, look, assets, allowed: allowed?.() }); stop ??= files.watch?.(paths => send({ pane: 1, is: 'changed', paths })); }
    else if (m.is === 'read' || m.is === 'bytes' || m.is === 'list') answer(m.id, files[m.is](m.path));
    else if (m.is === 'program') answer(m.id, Object.hasOwn(programs, m.path) ? programs[m.path]() : Promise.reject(new Error(`This software does not have the program ${m.path}`)));
    else if (m.is === 'write') answer(m.id, Object.hasOwn(writers, m.writer) ? writers[m.writer](m.message) : Promise.reject(new Error(`This software cannot change files with ${m.writer}`)));
    else if (m.is === 'allow') onAllow?.(m.what);
    else if (m.is === 'view') onOpen({ file: m.file, values: m.values });
    else if (m.is === 'state') onState?.(m.state);
  });
  return { give(v: Record<string, unknown>) { values = v; send({ pane: 1, is: 'given', values }); }, look(l: Look) { look = l; send({ pane: 1, is: 'look', look: l }); }, close() { stop?.(); } };
}
