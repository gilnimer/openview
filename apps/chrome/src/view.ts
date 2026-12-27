// The page of the extension: it reads the files, and gives them to the closed page that has the engine.
import { PARTS } from '@openview/engine/parts';
import { fromAddress } from '@openview/engine/address';
import { servePane, type OutsideOptions } from '@openview/pane/outside';
import { HOST, type Answer, type Message } from '@openview/dreamteamer/messages';
import { allow, allowWrite, folderFor, writes } from './allowed.ts';
import { BITBUCKET, bitbucketFiles } from './bitbucket.ts';
import { filesOf } from './files.ts';
import { GITHUB, gitHubFiles } from './github.ts';

const q = new URLSearchParams(location.search), file = q.get('file')!, given = q.get('given') ?? '';
/** The places on the web, by the start of their addresses. Any other view is on this computer. */
const web = { [GITHUB]: { name: 'GitHub', files: gitHubFiles }, [BITBUCKET]: { name: 'Bitbucket', files: bitbucketFiles } }[q.get('origin')!];
let pane: ReturnType<typeof servePane> | null = null;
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
/** A change of a record, or a new one. Chrome starts the command of the dreamteamer writer for it, and the command then ends. */
async function writeRecord(m: Message, root: string) {
  if (m.folder !== root && !m.folder.startsWith(root + '/')) throw new Error(`${m.folder} is outside ${root}, the folder of this view`);
  // the files of an unpacked extension are read again at once, but its manifest is not
  if (!chrome.runtime.sendNativeMessage) throw new Error('Chrome has an older Open View, which only reads. Go to chrome://extensions, remove Open View, and load it again');
  let a: Answer;
  try { a = await chrome.runtime.sendNativeMessage(HOST, m); }
  catch (e: any) { throw new Error(`Chrome could not start the dreamteamer writer: ${e.message} It needs a setup, one time: see “Change records” in the README of Open View`); }
  // the command is installed apart from the extension
  if ('says' in a) throw new Error(m.is === 'create' && a.says === 'the message is not one that this writer knows' ? 'the dreamteamer writer of Chrome is older than Open View, and makes no new records. Run: npm install --global @openview/dreamteamer' : a.says);
  return a;
}
/** What a view gets from the place where it is: its files, and what it may change there. */
type Place = Pick<OutsideOptions, 'files' | 'writers' | 'allowed' | 'onAllow'>;
async function onThisComputer(root: string): Promise<Place> {
  const files = filesOf(root), may = await writes();
  return {
    files, allowed: () => may, onAllow: what => { may.push(what); allowWrite(what); },
    writers: { '@openview/dreamteamer': async m => { const a = await writeRecord(m, root); if (m.is !== 'ready') files.lookNow(); return a; } },
  };
}
const onTheWeb = async ({ name, files }: NonNullable<typeof web>): Promise<Place> => ({
  files: await files(file),
  writers: { '@openview/dreamteamer': async () => { throw new Error(`These files are on ${name}, and a view only reads them there. Clone the repository to change them`); } },
});
async function show(values: Record<string, unknown>, place: Place) {
  const inside = document.createElement('iframe');
  const [worker, wasm, json] = await Promise.all([fetch('worker.js').then(r => r.text()), bytes('duckdb.wasm'), bytes('json.wasm')]);
  const parts = Object.fromEntries(await Promise.all(PARTS.map(async p => [p, await bytes(`${p}.wasm`)] as const)));
  pane = servePane({
    port: { send: m => inside.contentWindow!.postMessage(m, '*'), hear: f => addEventListener('message', e => { if (e.source === inside.contentWindow) f(e.data); }) },
    ...place, file, values, assets: { worker, wasm, json, parts },
    programs: { kubernetes: async () => ({ worker: await (await fetch('kubernetes.js')).text(), wasm: await bytes('kubernetes.wasm.gz') }) },
    onOpen: v => tell({ openview: 'go', ...v }),
    onState: s => { document.body.dataset.state = s.is; if (s.is === 'drawn') tell({ openview: 'title', title: s.title }); },
  });
  inside.title = 'View'; inside.src = chrome.runtime.getURL('inside.html');
  $('view').append(inside);
}
$('code').onclick = () => tell({ openview: 'code' });
$('folder').onclick = () => ask();
/** The address changed: the same view, with other values. */
addEventListener('message', e => {
  if (e.source !== parent || e.data?.openview !== 'given') return;
  try { const v = fromAddress(String(e.data.given)); if (pane) return pane.give(v); } catch { /* the page says what is wrong when it opens */ }
  q.set('given', String(e.data.given));
  location.replace('?' + q);
});
/** Says what is wrong, and gives one way on. */
function stop(says: string, label: string, go: () => void) {
  const p = document.createElement('p'), b = document.createElement('button');
  p.textContent = says; b.textContent = label; b.onclick = go;
  $('ask').replaceChildren(p, b); $('view').hidden = true; $('ask').hidden = false; document.body.dataset.state = 'failed';
}
async function start() {
  let values: Record<string, unknown>;
  try { values = fromAddress(given); } catch (e: any) { return stop(e.message, 'Open the view without the part after #', () => tell({ openview: 'go', file, values: {} })); }
  if (web) return show(values, await onTheWeb(web));
  const root = await folderFor(file);
  return root ? show(values, await onThisComputer(root)) : ask();
}
$('folder').hidden = !!web;   // there, a view may read its own repository
start().catch(e => stop(e.message, 'Try again', () => location.reload()));
