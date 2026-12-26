// In the page of the editor: the engine, with the look of the theme.
import { runPane } from '@openview/pane/inside';
import { react } from '@openview/react/framework';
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
  host: 'vscode', element: document.getElementById('view')!, frameworks: [react], readers: [markdown, files], writers: run => [dreamteamer(m => run('@openview/dreamteamer', m))], nonce,
  assets: async () => { const [w, d, j] = await Promise.all([fetch(worker).then(r => r.text()), bytes(wasm), bytes(json)]); return { worker: w, wasm: d, json: j }; },
});
new MutationObserver(() => hear({ pane: 1, is: 'look', look: look() })).observe(document.body, { attributes: true, attributeFilter: ['class'] });
