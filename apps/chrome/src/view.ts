// The page of the extension: it reads the files, and gives them to the closed page that has the engine.
import { servePane } from '@openview/pane/outside';
import { allow, folderFor } from './allowed.ts';
import { filesOf } from './files.ts';

const q = new URLSearchParams(location.search), file = q.get('file')!, values = JSON.parse(q.get('values')!);
const $ = (id: string) => document.getElementById(id)!, tell = (m: Record<string, unknown>) => parent.postMessage(m, '*');
const bytes = async (name: string) => new Uint8Array(await (await fetch(name)).arrayBuffer());

/** The folders above the view that a person can choose. The home folder and what is above it hold too much. */
function choices() {
  const out: string[] = [];
  for (let d = file.slice(0, file.lastIndexOf('/')); d && !/^\/(Users|home)(\/[^/]*)?$/.test(d); d = d.slice(0, d.lastIndexOf('/'))) out.push(d);
  return out;
}
function ask() {
  const p = document.createElement('p');
  p.textContent = 'Which folder may this view read? Choose the one that holds the view and its files. Other views in that folder may read it too.';
  $('ask').replaceChildren(p,
    ...choices().map(d => { const b = document.createElement('button'); b.textContent = d; b.onclick = async () => { await allow(file, d); location.reload(); }; return b; }));
  $('view').hidden = true; $('ask').hidden = false; document.body.dataset.state = 'asking';
}
async function show(root: string) {
  const inside = document.createElement('iframe');
  const [worker, wasm, json] = await Promise.all([fetch('worker.js').then(r => r.text()), bytes('duckdb.wasm'), bytes('json.wasm')]);
  servePane({
    port: { send: m => inside.contentWindow!.postMessage(m, '*'), hear: f => addEventListener('message', e => { if (e.source === inside.contentWindow) f(e.data); }) },
    file, values, files: filesOf(root), assets: { worker, wasm, json },
    onOpen: v => tell({ openview: 'go', ...v }),
    onState: s => { document.body.dataset.state = s.is; if (s.is === 'drawn') tell({ openview: 'title', title: s.title }); },
  });
  inside.title = 'View'; inside.src = chrome.runtime.getURL('inside.html');
  $('view').append(inside);
}
$('code').onclick = () => tell({ openview: 'code' });
$('folder').onclick = () => ask();
const root = await folderFor(file);
if (root) show(root); else ask();
