// Open View in VS Code: a .view.tsx file opens as its drawing. The engine runs in the editor's page; this side only
// gives it the files of the folders that are open in this window. A change of a record stays in the folder that holds the view.
import path from 'node:path';
import crypto from 'node:crypto';
import * as vscode from 'vscode';
import { start } from '@openview/dreamteamer/start';
import { servePane } from '@openview/pane/outside';
import { panel } from './panel.ts';
import type { Message } from '@openview/dreamteamer/messages';
import { filesOf } from './files.ts';

const VIEW = 'openview.view', ALLOWED = 'openview.allowed';

/** The tab for views that were given something, one for each open folder, with what it showed before. */
type Given = { panel: vscode.WebviewPanel; here: Showing; back: Showing[]; drawn: Drawn };
type Drawn = { close(): void; give(values: Record<string, unknown>): void };
type Showing = { uri: vscode.Uri; values: Record<string, unknown> };
const given = new Map<string, Given>();

export function activate(context: vscode.ExtensionContext) {
  const inFront = () => (vscode.window.tabGroups.activeTabGroup.activeTab?.input as { uri?: vscode.Uri } | undefined)?.uri;
  const beside = (to: string) => (uri?: vscode.Uri) => {
    const at = uri ?? inFront();
    if (at) return vscode.commands.executeCommand('vscode.openWith', at, to, vscode.ViewColumn.Beside);
  };
  context.subscriptions.push(
    panel(VIEW),
    vscode.window.registerCustomEditorProvider(VIEW, {
      openCustomDocument: uri => ({ uri, dispose() {} }),
      async resolveCustomEditor(doc, panel) {
        if (doc.uri.scheme === 'git') {   // an old version, in a comparison: the files it was made of are not here
          const text = new TextDecoder().decode(await vscode.workspace.fs.readFile(doc.uri));
          panel.webview.html = `<!doctype html><pre>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>`;
          return;
        }
        panel.onDidDispose(draw(context, { uri: doc.uri, values: {} }, panel).close);
      },
    }, { webviewOptions: { retainContextWhenHidden: true }, supportsMultipleEditorsPerDocument: true }),
    vscode.commands.registerCommand('openview.code', beside('default')),
    vscode.commands.registerCommand('openview.show', beside(VIEW)),
    vscode.commands.registerCommand('openview.switch', switchTo),
    vscode.commands.registerCommand('openview.back', () => {
      const g = [...given.values()].find(g => g.panel.active && g.back.length);
      if (g) showIn(context, g, g.back.pop()!);
    }),
    vscode.commands.registerCommand('openview.forget', async () => { await context.workspaceState.update(ALLOWED, undefined); vscode.window.showInformationMessage('Each view that you open from now on asks again before it changes files.'); }),
  );
}

/** Shows something else in the tab. The same view only gets other values, which is faster than a new start. */
function showIn(context: vscode.ExtensionContext, g: Given, to: Showing) {
  if (g.here.uri.path === to.uri.path) g.drawn.give(to.values);
  else { g.drawn.close(); g.drawn = draw(context, to, g.panel); }
  g.here = to;
  canGoBack();
}
const canGoBack = () => vscode.commands.executeCommand('setContext', 'openview.canGoBack', [...given.values()].some(g => g.panel.active && g.back.length > 0));

/** The drawing in place of its code, or the code in place of its drawing. */
async function switchTo() {
  const group = vscode.window.tabGroups.activeTabGroup, tab = group.activeTab, input = tab?.input;
  const to = input instanceof vscode.TabInputCustom && input.viewType === VIEW ? 'default' : input instanceof vscode.TabInputText && input.uri.path.endsWith('.view.tsx') ? VIEW : null;
  if (!tab || !to) return;
  await vscode.commands.executeCommand('vscode.openWith', (input as vscode.TabInputText).uri, to);
  const now = vscode.window.tabGroups.activeTabGroup;
  if (now.activeTab !== tab && now.tabs.includes(tab) && !tab.isDirty) await vscode.window.tabGroups.close(tab);
}

/** Opens a view for one thing. A second one takes the place of the first, and Back returns to it. */
function openGiven(context: vscode.ExtensionContext, to: Showing, column?: vscode.ViewColumn) {
  const key = vscode.workspace.getWorkspaceFolder(to.uri)!.uri.toString(), same = (a: Showing) => JSON.stringify([a.uri.path, a.values]) === JSON.stringify([to.uri.path, to.values]);
  const g = given.get(key);
  if (g) {
    g.panel.reveal();
    if (!same(g.here)) { g.back.push(g.here); showIn(context, g, to); }
    return;
  }
  const panel = vscode.window.createWebviewPanel(VIEW + '.given', path.posix.basename(to.uri.path), column ?? vscode.ViewColumn.Active, { retainContextWhenHidden: true });
  given.set(key, { panel, here: to, back: [], drawn: draw(context, to, panel) });
  panel.onDidDispose(() => { given.get(key)?.drawn.close(); given.delete(key); canGoBack(); });
  panel.onDidChangeViewState(canGoBack);
}

/** Draws a view in a tab. */
function draw(context: vscode.ExtensionContext, { uri, values }: Showing, panel: vscode.WebviewPanel): Drawn {
  const dist = vscode.Uri.joinPath(context.extensionUri, 'dist'), allowed = () => context.workspaceState.get<string[]>(ALLOWED, []);
  const web = panel.webview, nonce = crypto.randomBytes(16).toString('base64'), at = (f: string) => web.asWebviewUri(vscode.Uri.joinPath(dist, f));
  web.options = { enableScripts: true, localResourceRoots: [dist] };
  const folder = vscode.workspace.getWorkspaceFolder(uri);
  if (!folder) { web.html = '<p>This view is not in an open folder. Open the folder that holds the view and its files: File, Open Folder.</p>'; return { close() {}, give() {} }; }

  let live = true;   // a tab can show another view later: an answer for this one must not reach it
  const heard: vscode.Disposable[] = [];
  const pane = servePane({
    port: { send: m => { if (live) web.postMessage(m); }, hear: f => { heard.push(web.onDidReceiveMessage(f)); } },
    file: uri.path, values, files: filesOf(vscode.workspace.workspaceFolders!.filter(f => f.uri.scheme === uri.scheme && f.uri.authority === uri.authority)),
    allowed, onAllow: what => { context.workspaceState.update(ALLOWED, [...new Set([...allowed(), what])]); },
    writers: { '@openview/dreamteamer': m => writeRecord(m, folder, vscode.Uri.joinPath(dist, 'openview-dreamteamer.mjs').fsPath) },
    // a view with no values is its file
    onOpen: v => {
      const to = uri.with({ path: v.file });
      if (Object.keys(v.values).length) openGiven(context, { uri: to, values: v.values }, panel.viewColumn);
      else vscode.commands.executeCommand('vscode.openWith', to, VIEW, panel.viewColumn);
    },
    onState: s => { if (s.is === 'drawn' && panel.title !== s.title) panel.title = s.title; },
  });
  web.html = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}' 'wasm-unsafe-eval'; worker-src blob:; connect-src blob: ${web.cspSource}; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; font-src data:">
<style>html,body{height:100%;margin:0;padding:0}#view{height:100%}</style></head>
<body data-nonce="${nonce}" data-worker="${at('worker.js')}" data-wasm="${at('duckdb.wasm')}" data-json="${at('json.wasm')}"><div id="view"></div><script nonce="${nonce}" src="${at('inside.js')}"></script></body></html>`;
  return { close() { live = false; pane.close(); heard.forEach(h => h.dispose()); }, give: pane.give };
}

/** A change of a record, or a new one. The command of the dreamteamer writer does it, in the Node that VS Code brings, and then ends. */
async function writeRecord(m: Message, folder: vscode.WorkspaceFolder, command: string) {
  if (folder.uri.scheme !== 'file') throw new Error('the dreamteamer writer works only on folders of this computer');
  if (m.is === 'mutate' && vscode.workspace.textDocuments.some(d => d.isDirty && d.uri.path === m.file)) throw new Error('the file is open in the editor with changes that are not saved. Save it or undo them first');
  return start(m, { node: process.execPath, command, folders: [folder.uri.fsPath], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
}
