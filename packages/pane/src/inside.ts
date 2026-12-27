// In the page: the engine, with files that come by messages.
import { startEngine, type Engine, type Files, type Framework, type Key, type Opened, type Program, type Programs, type Reader, type Writer } from '@openview/engine';
import type { Assets, FromPage, Port, ToPage } from './messages.ts';

export type InsideOptions = {
  port: Port; /** the name of the software, for host() */ host: string; element: HTMLElement; frameworks: Framework[]; readers: Reader[];
  /** the writers. Their work is done outside this page: `run` gives a message to the one of that name */
  writers?(run: (writer: string, message: unknown) => Promise<unknown>): Writer[];
  /** the database, when the page can get it by itself; else it comes with the first message */
  assets?: () => Promise<Assets>;
  /** the programs of the readers, when the page can get them by itself; else their names, and each one comes by message when a reader needs it */
  programs?: Programs | string[];
  /** for software with keys of its own: a key that a person pressed in the view, and that the view did not use */
  onKey?(key: Key): void;
  /** for a page whose policy lets only marked scripts run */
  nonce?: string;
};

export function runPane({ port, host, element, frameworks, readers, writers, assets, programs = [], onKey, nonce }: InsideOptions) {
  const send = (m: FromPage) => port.send(m);
  const waiting = new Map<number, { ok(v: any): void; no(e: Error): void }>(), watching = new Set<(paths: string[]) => void>();
  let count = 0, engine: Promise<Engine> | null = null, opened: Opened | null = null;
  const ask = <T>(is: 'read' | 'bytes' | 'list' | 'program', path: string) => new Promise<T>((ok, no) => { waiting.set(++count, { ok, no }); send({ pane: 1, is, id: count, path }); });
  const run = (writer: string, message: unknown) => new Promise((ok, no) => { waiting.set(++count, { ok, no }); send({ pane: 1, is: 'write', id: count, writer, message }); });
  const files: Files = {
    read: path => ask('read', path), bytes: path => ask('bytes', path), list: path => ask('list', path),
    watch: f => { watching.add(f); return () => { watching.delete(f); }; },
  };

  port.hear((m: ToPage) => {
    if (m?.pane !== 1) return;
    if (m.is === 'answer') { const w = waiting.get(m.id); waiting.delete(m.id); m.failed ? w?.no(new Error(m.failed)) : w?.ok(m.value ?? null); }
    else if (m.is === 'changed') watching.forEach(f => f(m.paths));
    else if (m.is === 'look') opened?.look(m.look);
    else if (m.is === 'given') engine?.then(() => opened?.give(m.values), () => {});
    else if (m.is === 'open') {
      engine ??= (async () => startEngine({ host, frameworks, readers, writers: writers?.(run), nonce, programs: Array.isArray(programs) ? Object.fromEntries(programs.map(p => [p, () => ask<Program>('program', p)])) : programs, assets: m.assets ?? await assets!() }))();
      engine.then(e => {
        opened?.close();
        opened = e.open({ file: m.file, values: m.values, look: m.look, allowed: m.allowed, files, element, onKey, onAllow: what => send({ pane: 1, is: 'allow', what }), onOpen: v => send({ pane: 1, is: 'view', ...v }), onState: state => send({ pane: 1, is: 'state', state }) });
      }, e => { element.textContent = `The engine did not start: ${e.message}`; send({ pane: 1, is: 'state', state: { is: 'failed', says: e.message } }); });
    }
  });
  send({ pane: 1, is: 'ready' });
}
