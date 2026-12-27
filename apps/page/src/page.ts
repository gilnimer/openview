// A plain web page with the engine inside. This is all that a software must do to show open views.
import { startEngine, type Files, type Opened } from '@openview/engine';
import { fromAddress, toAddress } from '@openview/engine/address';
import { react } from '@openview/react/framework';
import { PARTS } from '@openview/engine/parts';
import { code } from '@openview/code/reader';
import { duckdb } from '@openview/duckdb/reader';
import { kubernetes } from '@openview/kubernetes/reader';
import { terraform } from '@openview/terraform/reader';
import { files as listed } from '@openview/files/reader';
import { markdown } from '@openview/markdown/reader';

const get = async (url: string) => { const r = await fetch(url); return r.status === 404 ? null : r.ok ? r : Promise.reject(new Error(await r.text())); };
const files: Files = {
  read: async path => (await get('/files/read?path=' + encodeURIComponent(path)))?.text() ?? null,
  bytes: async path => { const r = await get('/files/read?path=' + encodeURIComponent(path)); return r && new Uint8Array(await r.arrayBuffer()); },
  list: async folder => (await get('/files/list?path=' + encodeURIComponent(folder)))?.json() ?? null,
  watch: changed => { const s = new EventSource('/files/watch'); s.onmessage = e => changed(JSON.parse(e.data)); return () => s.close(); },
};
const bytes = async (url: string) => new Uint8Array(await (await fetch(url)).arrayBuffer());
const [worker, wasm, json] = await Promise.all([fetch('/worker.js').then(r => r.text()), bytes('/duckdb.wasm'), bytes('/json.wasm')]);

const parts = Object.fromEntries(await Promise.all(PARTS.map(async p => [p, await bytes(`/${p}.wasm`)] as const)));

const engine = await startEngine({ host: 'page', frameworks: [react], readers: [markdown, listed, duckdb, terraform, kubernetes, code], assets: { worker, wasm, json, parts }, programs: { kubernetes: async () => ({ worker: await (await fetch('/kubernetes.js')).text(), wasm: await bytes('/kubernetes.wasm.gz') }) } });
const element = document.getElementById('view')!;
let shown: (Opened & { file: string }) | null = null;

// the address of the page says which view is open, and with what
function show() {
  const q = new URLSearchParams(location.search), file = q.get('view');
  if (shown && shown.file === file) { shown.give(fromAddress(location.hash)); return; }
  shown?.close(); shown = null;
  if (!file) { element.textContent = 'Name a view in the address: ?view=/views/board.view.tsx'; return; }
  shown = Object.assign(engine.open({
    file, values: fromAddress(location.hash), files, element,
    onOpen: v => { history.pushState(null, '', '?' + new URLSearchParams({ view: v.file }) + '#' + toAddress(v.values)); show(); },
    onState: s => { document.body.dataset.state = s.is; if (s.is === 'drawn') document.title = s.title; },
  }), { file });
}
addEventListener('popstate', show);
show();
