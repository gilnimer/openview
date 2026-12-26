// The engine: it opens a view in an element, answers its questions from the files, and gives it nothing it did not name.
import { compile, type Compiled } from './compile.ts';
import { startDatabase, type Database } from './database.ts';
import { frameText } from './frame.ts';
import { folderOf, resolve } from './paths.ts';
import type { Files, Framework, Gap, Look, Reader, Rows, Source } from './types.ts';

export type * from './types.ts';

export type EngineOptions = {
  /** what views may be written with */
  frameworks: Framework[];
  /** what views may read files with */
  readers: Reader[];
  /** the database, from this package's dist folder: worker.js, duckdb.wasm and json.wasm */
  assets: { worker: string; wasm: Uint8Array; json: Uint8Array };
  /** for a page whose policy lets only marked scripts run: the mark */
  nonce?: string;
};
export type OpenOptions = {
  /** the view file */
  file: string;
  /** what the view was given, when it needs something */
  values?: Record<string, unknown>;
  files: Files;
  element: HTMLElement;
  look?: Look;
  /** the view asked to open another view. Without this, the engine says that this software cannot */
  onOpen?(view: { file: string; values: Record<string, unknown> }): void;
  onState?(state: State): void;
};
export type State = { is: 'opening' } | { is: 'drawn'; title: string; gaps: Gap[] } | { is: 'failed'; says: string };
export type Opened = { look(l: Look): void; close(): void };
export type Engine = { open(o: OpenOptions): Opened; close(): Promise<void> };

export async function startEngine(o: EngineOptions): Promise<Engine> {
  const database = await startDatabase(o.assets);
  return { open: view => open(view, o, database), close: () => database.close() };
}

const CSS = `.ov{display:flex;flex-direction:column;min-height:0}.ov>iframe{flex:1;min-height:0;width:100%;border:0;display:block}
.ov-says{font:13px/1.5 system-ui,sans-serif;padding:8px 14px;border-top:1px solid #d29922;background:color-mix(in srgb,#d29922 14%,transparent);color:inherit;margin:0;white-space:pre-wrap}
.ov-says.bad{border-color:#cf222e;background:color-mix(in srgb,#cf222e 14%,transparent)}.ov-says summary{cursor:pointer}.ov-says ul{margin:4px 0 0;padding-left:18px}`;

function open(o: OpenOptions, engine: EngineOptions, database: Database): Opened {
  if (!document.getElementById('ov-css')) { const s = document.createElement('style'); s.id = 'ov-css'; s.textContent = CSS; document.head.append(s); }
  const { element, files, file } = o, values = o.values ?? {};
  let look = o.look;
  element.classList.add('ov');
  let frame: HTMLIFrameElement | null = null, made: Compiled | null = null, turn = 0, title = '';
  let tables = new Map<string, Promise<Rows>>();
  let gaps = new Map<string, Gap>();

  const notes = document.createElement('div');
  const say = (text: string, bad = false) => { const p = document.createElement('p'); p.className = bad ? 'ov-says bad' : 'ov-says'; p.textContent = text; notes.append(p); };
  const fail = (says: string) => { frame = null; notes.replaceChildren(); say(says, true); element.replaceChildren(notes); o.onState?.({ is: 'failed', says }); };
  // the engine shows what could not be read, outside the frame: a view cannot hide it
  const showGaps = () => {
    notes.querySelector('details')?.remove();
    if (!gaps.size) return;
    const d = document.createElement('details'), s = document.createElement('summary'), ul = document.createElement('ul');
    d.className = 'ov-says';
    s.textContent = gaps.size === 1 ? '1 thing in the files could not be read' : `${gaps.size} things in the files could not be read`;
    for (const g of gaps.values()) { const li = document.createElement('li'); li.textContent = `${g.file}: ${g.says}`; ul.append(li); }
    d.append(s, ul); notes.append(d);
  };

  async function draw() {
    const mine = ++turn;
    o.onState?.({ is: 'opening' });
    try {
      const c = await compile(file, files, engine.readers, engine.frameworks);
      if (mine !== turn) return;
      const own = c.views.get(file)!, missing = Object.entries(own.needs).filter(([k]) => values[k] == null);
      if (missing.length) throw new Error(`This view needs ${missing.map(([k, what]) => `${k}: ${what}`).join(', and ')}. Open it from a view that gives it.`);
      made = c; title = own.title; tables = new Map(); gaps = new Map();
      frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.title = title;
      frame.srcdoc = frameText({ framework: c.framework.script, view: c.script, look, nonce: engine.nonce, start: { file, values } });
      notes.replaceChildren();
      element.replaceChildren(frame, notes);
    } catch (e: any) { if (mine === turn) { made = null; fail(e.message); } }
  }

  /** The rows of one source of a view, read once until a file changes. */
  function rowsOf(view: string, s: Source): Promise<Rows> {
    const folder = folderOf(view), key = JSON.stringify([folder, s]);
    if (!tables.has(key)) tables.set(key, engine.readers.find(r => r.name === s.reader)!.read[s.call]({ files, path: written => resolve(folder, written) }, ...s.args)
      .then(r => { for (const g of r.gaps) gaps.set(g.file + g.says, g); showGaps(); return r; }));
    return tables.get(key)!;
  }
  /** A question of a view, over the sources that this view names and no others. */
  async function answer(view: unknown, sql: string, given: Record<string, unknown>) {
    const named = made?.views.get(String(view));
    if (!named) throw new Error(`${view} is not a part of this view`);
    const over: Record<string, Rows> = {};
    for (const [k, s] of Object.entries(named.sources)) over[k] = await rowsOf(String(view), s);
    return database.ask(sql, given, over);
  }

  const send = (m: Record<string, unknown>) => frame?.contentWindow?.postMessage({ openview: 1, ...m }, '*');
  function hear(e: MessageEvent) {
    const m = e.data;
    if (!frame || e.source !== frame.contentWindow || m?.openview !== 1) return;
    if (m.is === 'question') answer(m.view, String(m.sql), m.values ?? {}).then(r => send({ is: 'rows', id: m.id, ...r }), x => send({ is: 'rows', id: m.id, failed: String(x.message ?? x) }));
    else if (m.is === 'open') {
      if (!made?.views.has(m.view)) say(`The view asked to open ${m.view}, and it does not import that view.`, true);
      else if (!o.onOpen) say('This software cannot open another view from here.');
      else o.onOpen({ file: m.view, values: m.values ?? {} });
    }
    else if (m.is === 'drawn') o.onState?.({ is: 'drawn', title, gaps: [...gaps.values()] });
    else if (m.is === 'failed') { say(`${title} stopped: ${m.says}`, true); o.onState?.({ is: 'failed', says: String(m.says) }); }
  }
  addEventListener('message', hear);

  const stop = files.watch?.(changed => {
    if (!made || changed.some(f => made!.files.has(f))) { draw(); return; }
    tables = new Map(); gaps = new Map(); showGaps();
    database.forget().then(() => send({ is: 'changed' }));
  });
  draw();
  return { look(l) { look = l; send({ is: 'look', look: l }); }, close() { turn++; frame = null; removeEventListener('message', hear); stop?.(); element.replaceChildren(); element.classList.remove('ov'); } };
}
