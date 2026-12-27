// In the page of the editor: the engine, with the look of the theme.
import { runPane } from '@openview/pane/inside';
import { react } from '@openview/react/framework';
import { PARTS } from '@openview/engine/parts';
import { code as codeReader } from '@openview/code/reader';
import { duckdb } from '@openview/duckdb/reader';
import { kubernetes } from '@openview/kubernetes/reader';
import { terraform } from '@openview/terraform/reader';
import { files } from '@openview/files/reader';
import { markdown } from '@openview/markdown/reader';
import { dreamteamer } from '@openview/dreamteamer/writer';
import type { Look } from '@openview/engine';

declare const acquireVsCodeApi: () => { postMessage(m: unknown): void };
const { nonce, worker, wasm, json } = document.body.dataset as Record<string, string>, code = acquireVsCodeApi();
const bytes = async (url: string) => new Uint8Array(await (await fetch(url)).arrayBuffer());

function look(): Look {
  const css = getComputedStyle(document.documentElement), v = (name: string) => css.getPropertyValue('--vscode-' + name).trim() || undefined;
  return {
    scheme: /vscode-(dark|high-contrast)(?!-light)/.test(document.body.className) ? 'dark' : 'light',
    text: v('editor-foreground'), quiet: v('descriptionForeground'), back: v('editor-background'), raised: v('sideBar-background'), line: v('editorWidget-border') ?? v('panel-border'),
    accent: v('focusBorder'), good: v('charts-green'), warn: v('charts-yellow'), bad: v('errorForeground'), font: v('font-family'), 'font-fixed': v('editor-font-family'),
  };
}
let hear: (m: unknown) => void = () => {};
runPane({
  port: {
    send: m => code.postMessage(m),
    // the frame of the view can also send messages to this page, but it has no origin; those of VS Code have the origin of this page
    hear: f => { hear = f; addEventListener('message', e => { if (e.origin === location.origin) f(e.data?.is === 'open' ? { ...e.data, look: look() } : e.data); }); },
  },
  host: 'vscode', element: document.getElementById('view')!, frameworks: [react], readers: [markdown, files, duckdb, terraform, kubernetes, codeReader], writers: run => [dreamteamer(m => run('@openview/dreamteamer', m))], nonce,
  // VS Code hears the keys of this page, and turns off its menu keys while the page has the focus. It does not hear the frame of the view
  onKey: ({ type, ...key }) => dispatchEvent(new KeyboardEvent(type, key)),
  programs: { kubernetes: async () => ({ worker: await (await fetch(worker.replace('worker.js', 'kubernetes.js'))).text(), wasm: await bytes(worker.replace('worker.js', 'kubernetes.wasm.gz')) }) },
  assets: async () => { const [w, d, j] = await Promise.all([fetch(worker).then(r => r.text()), bytes(wasm), bytes(json)]); return { worker: w, wasm: d, json: j, parts: Object.fromEntries(await Promise.all(PARTS.map(async p => [p, await bytes(json.replace('json.wasm', `${p}.wasm`))] as const))) }; },
});
// VS Code gives the focus back to this page, for example after its command line: it belongs to the view
let here = false, pressed = 0;
addEventListener('mousedown', () => { pressed = Date.now(); }, true);   // a person selects text in the messages below the view
addEventListener('blur', () => { here = false; });   // also when the focus goes from this page into the view
addEventListener('focus', () => {
  here = true;
  setTimeout(() => {
    const frame = document.querySelector<HTMLElement>('#view > iframe'), now = document.activeElement;
    if (here && frame && Date.now() - pressed > 300 && (now === frame || now === document.body)) { frame.blur(); frame.focus(); }   // without blur, the browser thinks that the frame has it
  });
});
new MutationObserver(() => hear({ pane: 1, is: 'look', look: look() })).observe(document.body, { attributes: true, attributeFilter: ['class'] });
