// The engine: it opens a view in an element, answers its questions from the files, and gives it nothing it did not name.
import { compile, type Compiled } from './compile.ts';
import { startDatabase, type Assets, type Database } from './database.ts';
import { frameText } from './frame.ts';
import { folderOf, resolve } from './paths.ts';
import type { Change, Fields, Files, Framework, Gap, Look, FromDuckDB, Program, Programs, Reader, ReaderCall, Rows, Writer, Writes } from './types.ts';

export type * from './types.ts';

export type EngineOptions = {
  /** the name of the software that shows the views, such as vscode. A view can ask for it, with host() */
  host: string;
  /** what views may be written with */
  frameworks: Framework[];
  /** what views may read files with */
  readers: Reader[];
  /** what views may change files with. Without this, every view opens and none can change a file */
  writers?: Writer[];
  /** the database, from this package's dist folder: worker.js, duckdb.wasm and json.wasm. `parts` are the formats that DuckDB
   *  keeps apart, by name: excel.wasm is `excel`. Without one, a view that needs it says so */
  assets: Assets;
  /** the programs that some readers need, by name: `kubernetes` for @openview/kubernetes. Without one, a view that needs it says so */
  programs?: Programs;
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
  /** for software with keys of its own, which gets none while the view has the focus: a key that a person pressed there, and that the view did not use */
  onKey?(key: Key): void;
  /** what a person allowed before, as onAllow gave it. The engine asks before the first change of all else */
  allowed?: string[];
  onAllow?(what: string): void;
};
export type Key = { type: 'keydown' | 'keyup'; key: string; code: string; keyCode: number; shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean; repeat: boolean };
export type State = { is: 'opening' } | { is: 'drawn'; title: string; gaps: Gap[] } | { is: 'failed'; says: string };
export type Opened = {
  look(l: Look): void;
  /** the same view, with other values. It begins again from its start, but the engine and its rows stay */
  give(values: Record<string, unknown>): void;
  close(): void };
export type Engine = { open(o: OpenOptions): Opened; close(): Promise<void> };

export async function startEngine(o: EngineOptions): Promise<Engine> {
  if (!o.host) throw new Error('startEngine needs host: the name of the software that shows the views');
  const database = await startDatabase(o.assets), programs = new Map<string, Promise<Program>>();
  const program = (name: string) => {
    if (!o.programs || !Object.hasOwn(o.programs, name)) return Promise.reject(new Error(`This reader needs the program ${name}, and this software does not have it`));
    if (!programs.has(name)) programs.set(name, o.programs[name]());
    return programs.get(name)!;
  };
  return { open: view => open(view, o, database, program), close: () => database.close() };
}

const CSS = `.ov{display:flex;flex-direction:column;min-height:0}.ov>iframe{flex:1;min-height:0;width:100%;border:0;display:block}
.ov-says{font:13px/1.5 system-ui,sans-serif;padding:8px 14px;border-top:1px solid #d29922;background:color-mix(in srgb,#d29922 14%,transparent);color:inherit;margin:0;white-space:pre-wrap}
.ov-says.bad{border-color:#cf222e;background:color-mix(in srgb,#cf222e 14%,transparent)}.ov-says summary{cursor:pointer}.ov-says ul{margin:4px 0 0;padding-left:18px}
.ov-ask{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}.ov-ask span{flex:1 1 40ch}.ov-ask button{font:inherit;padding:3px 14px;border-radius:6px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer}.ov-ask button:disabled{opacity:.5}`;

function open(o: OpenOptions, engine: EngineOptions, database: Database, program: (name: string) => Promise<Program>): Opened {
  if (!document.getElementById('ov-css')) { const s = document.createElement('style'); s.id = 'ov-css'; s.textContent = CSS; document.head.append(s); }
  const { element, files, file } = o;
  let values = o.values ?? {};
  let look = o.look;
  element.classList.add('ov');
  let frame: HTMLIFrameElement | null = null, made: Compiled | null = null, turn = 0, title = '', drawn = false, keys: MessagePort | null = null;
  let tables = new Map<string, Promise<Rows | FromDuckDB>>();
  let gaps = new Map<string, Gap>(), onces = new Map<string, Promise<any>>();
  const allowed = new Set(o.allowed), refused = new Set<string>();
  let ready = new Map<string, Promise<unknown>>(), asked = new Map<string, Promise<void>>();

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

  const missing = (c: Compiled) => Object.entries(c.views.get(file)!.needs).filter(([k]) => values[k] == null);
  async function draw() {
    const mine = ++turn;
    o.onState?.({ is: 'opening' });
    try {
      const c = await compile(file, files, engine.readers, engine.writers ?? [], engine.frameworks);
      if (mine !== turn) return;
      const own = c.views.get(file)!, not = missing(c);
      if (not.length) throw new Error(`This view needs ${not.map(([k, what]) => `${k}: ${what}`).join(', and ')}. Open it from a view that gives it.`);
      made = c; title = own.title; drawn = false; tables = new Map(); gaps = new Map(); onces = new Map(); ready = new Map(); asked = new Map();
      keys?.close(); keys = null;
      frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.title = title;
      frame.srcdoc = frameText({ host: engine.host, framework: c.framework.script, view: c.script, look, nonce: engine.nonce, keys: !!o.onKey, start: { file, values } });
      notes.replaceChildren();
      element.replaceChildren(frame, notes);
    } catch (e: any) { if (mine === turn) { made = null; fail(e.message); } }
  }

  const once = <T>(key: string, make: () => Promise<T>): Promise<T> => { if (!onces.has(key)) onces.set(key, make()); return onces.get(key)!; };
  /** The rows of one reader of a view, read once until a file changes. */
  function rowsOf(view: string, s: ReaderCall): Promise<Rows | FromDuckDB> {
    const folder = folderOf(view), key = JSON.stringify([folder, s]);
    if (!tables.has(key)) tables.set(key, engine.readers.find(r => r.name === s.reader)!.read[s.call]({ files, path: written => resolve(folder, written), once: (k, make) => once(s.reader + k, make), program }, ...s.args)
      .then(r => { for (const g of r.gaps) gaps.set(g.file + g.says, g); showGaps(); return r; }));
    return tables.get(key)!;
  }
  /** A question of a view, over what this view names in `readers` and nothing else. */
  async function answer(view: unknown, sql: string, given: Record<string, unknown>) {
    const named = made?.views.get(String(view));
    if (!named) throw new Error(`${view} is not a part of this view`);
    // all at once: over the web, one after the other is slow
    const over = await Promise.all(Object.entries(named.readers).map(async ([k, s]) => [k, await rowsOf(String(view), s)] as const));
    return database.ask(sql, given, Object.fromEntries(over));
  }

  /** The bytes of a file, for a picture or a video. Only of a file that a reader of this view lists in its column `file`, or that DuckDB reads for it. */
  async function bytes(view: string, at: string) {
    const named = made?.views.get(view);
    if (!named) throw new Error(`${view} is not a part of this view`);
    for (const s of Object.values(named.readers)) {
      const r = await rowsOf(view, s);
      if (!('rows' in r ? r.rows : r.files).some(x => x.file === at)) continue;
      const b = await files.bytes(at);
      if (!b) throw new Error(`there is no file ${at}`);
      return b;
    }
    throw new Error(`no reader of this view lists the file ${at}`);
  }
  /** One of the `writers` that a view names. `what` says which view, and what it can change or make: a person allows each apart. */
  function writerOf(view: string, name: string, make = false): { what: string; writes: Writes } {
    const c = made?.views.get(view)?.writers[name];
    if (!c) throw new Error(`this view names no writer ${name}`);
    const writer = engine.writers?.find(w => w.name === c.writer);
    if (!writer) throw new Error(`This software cannot change files with ${c.writer}`);
    const what = JSON.stringify([view, name, c, ...(make ? ['create'] : [])]);
    if (refused.has(what)) throw new Error(`You did not allow this view to ${does(name, make)}. Open the view again to answer again`);
    return { what, writes: writer.write[c.call]({ path: written => resolve(folderOf(view), written) }, ...c.args) };
  }
  const does = (name: string, make: boolean) => (make ? `make new files in ${name}` : `change ${name}`);
  async function isReady(view: string, name: string) {
    const { what, writes } = writerOf(view, name);
    if (!ready.has(what)) ready.set(what, writes.ready());
    await ready.get(what);
  }
  /** Asks the person, outside the frame, so that a view cannot answer for them. */
  function allow(view: string, name: string, what: string, make: boolean): Promise<void> {
    if (allowed.has(what)) return Promise.resolve();
    if (!asked.has(what)) asked.set(what, new Promise((ok, no) => {
      const own = made!.views.get(view)!, box = document.createElement('div'), text = document.createElement('span');
      const button = (label: string, f: () => void) => { const b = document.createElement('button'); b.textContent = label; b.disabled = true; setTimeout(() => { b.disabled = false; }, 600); b.onclick = () => { box.remove(); asked.delete(what); f(); }; return b; };   // not at once: a click that was meant for the view must not land here
      box.className = 'ov-says ov-ask'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-label', 'May this view change files?');
      text.textContent = `May the view “${own.title}” ${does(name, make)}? It can then ${make ? 'make' : 'change'} them at any time that it is open. View: ${view}. It writes with ${own.writers[name].writer}: ${own.writers[name].args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(', ')}`;
      box.append(text, button('Allow', () => { allowed.add(what); o.onAllow?.(what); ok(); }), button('No', () => { refused.add(what); no(new Error(`You did not allow this view to ${does(name, make)}`)); }));
      notes.append(box);
    }));
    return asked.get(what)!;
  }
  /** A change that a view asks for. The view gets the answer, and the engine shows a refusal: a view cannot hide it. */
  async function write<T>(view: string, name: string, make: boolean, work: (writes: Writes, allowed: () => Promise<void>) => Promise<T>): Promise<T> {
    notes.querySelector('.ov-refused')?.remove();
    try {
      const { what, writes } = writerOf(view, name, make);
      return await work(writes, () => allow(view, name, what, make));
    } catch (e: any) {
      ready = new Map();   // the reason can be that it is not ready any more
      say(`${name} did not change: ${e.message}`, true); notes.lastElementChild!.classList.add('ov-refused');
      throw e;
    }
  }
  const mutate = (view: string, name: string, at: unknown, change: Change) => write(view, name, false, async (writes, allowed) => {
    const fields = change && typeof change === 'object' ? Object.entries(change) : [];
    if (typeof at !== 'string') throw new Error('a change names the file of a row');
    if (!fields.length) throw new Error('a change names one field or more: { status: { from: …, to: … } }');
    for (const [k, v] of fields) if (v?.from === undefined || v?.to === undefined) throw new Error(`${k} needs from, the value that the view showed, and to, the new one. An empty field is null`);
    await allowed();
    await writes.mutate(at, change);
  });
  const create = (view: string, name: string, fields: Fields) => write(view, name, true, async (writes, allowed) => {
    if (!writes.create) throw new Error(`${made!.views.get(view)!.writers[name].writer} cannot make new files`);
    if (!fields || typeof fields !== 'object' || Array.isArray(fields) || !Object.values(fields).some(v => v != null && v !== '')) throw new Error('a new file needs one field or more: { title: … }');
    await allowed();
    return (await writes.create(fields)).file;
  });

  const send = (m: Record<string, unknown>) => frame?.contentWindow?.postMessage({ openview: 1, ...m }, '*');
  function hear(e: MessageEvent) {
    const m = e.data;
    if (!frame || e.source !== frame.contentWindow || m?.openview !== 1) return;
    if (m.is === 'question') answer(m.view, String(m.sql), m.values ?? {}).then(r => send({ is: 'rows', id: m.id, ...r }), x => send({ is: 'rows', id: m.id, failed: String(x.message ?? x) }));
    else if (m.is === 'file') bytes(String(m.view), String(m.file)).then(b => send({ is: 'done', id: m.id, value: b }), x => send({ is: 'done', id: m.id, failed: String(x.message ?? x) }));
    else if (m.is === 'ready' || m.is === 'mutate' || m.is === 'create') {
      const from = frame, view = String(m.view), name = String(m.writer), end = (a: { failed?: string; value?: unknown }) => { if (frame === from) send({ is: 'done', id: m.id, ...a }); };   // after a new drawing, nobody waits
      (m.is === 'ready' ? isReady(view, name) : m.is === 'mutate' ? mutate(view, name, m.file, m.change) : create(view, name, m.fields)).then(value => end({ value }), x => end({ failed: String(x.message ?? x) }));
    }
    else if (m.is === 'open') {
      if (!made?.views.has(m.view)) say(`The view asked to open ${m.view}, and it does not import that view.`, true);
      else if (!o.onOpen) say('This software cannot open another view from here.');
      else o.onOpen({ file: m.view, values: m.values ?? {} });
    }
    // the first one comes from the engine's own code in the frame, before the view runs. Another one is of the view: no
    else if (m.is === 'keys') { if (!keys && o.onKey && e.ports[0]) { keys = e.ports[0]; keys.onmessage = k => { if (frame && document.activeElement === frame) o.onKey!(k.data); }; } }
    else if (m.is === 'drawn') { drawn = true; o.onState?.({ is: 'drawn', title, gaps: [...gaps.values()] }); }
    // only the view that was opened names the place: a view inside it does not
    else if (m.is === 'title') {
      if (m.view !== file || !made) return;
      title = String(m.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) || made.views.get(file)!.title;
      if (frame) frame.title = title;
      if (drawn) o.onState?.({ is: 'drawn', title, gaps: [...gaps.values()] });
    }
    else if (m.is === 'failed') { say(`${title} stopped: ${m.says}`, true); o.onState?.({ is: 'failed', says: String(m.says) }); }
  }
  addEventListener('message', hear);

  const stop = files.watch?.(changed => {
    if (!made || changed.some(f => made!.files.has(f))) { draw(); return; }
    tables = new Map(); gaps = new Map(); onces = new Map(); showGaps();
    database.forget().then(() => send({ is: 'changed' }));
  });
  draw();
  const give = (v: Record<string, unknown>) => {
    values = v;
    if (!made || !drawn || missing(made).length) { draw(); return; }
    title = made.views.get(file)!.title;
    for (const e of notes.querySelectorAll('.ov-says:not(.ov-ask)')) if (e.tagName === 'P') e.remove();   // it was said about the values before
    send({ is: 'given', values });
  };
  return { give, look(l) { look = l; send({ is: 'look', look: l }); }, close() { turn++; frame = null; keys?.close(); removeEventListener('message', hear); stop?.(); element.replaceChildren(); element.classList.remove('ov'); } };
}
