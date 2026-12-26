// Open View in VS Code: a .view.tsx file opens as its drawing. The engine runs in the editor's page; this side only
// gives it the files of the workspace folder that holds the view.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as vscode from 'vscode';
import { start } from '@openview/dreamteamer/start';
import { servePane } from '@openview/pane/outside';
import type { Message } from '@openview/dreamteamer/messages';
import type { Files } from '@openview/engine';

const VIEW = 'openview.view', ALLOWED = 'openview.allowed';

export function activate(context: vscode.ExtensionContext) {
  const beside = (to: string) => (uri?: vscode.Uri) => {
    const at = uri ?? (vscode.window.tabGroups.activeTabGroup.activeTab?.input as { uri?: vscode.Uri } | undefined)?.uri;
    if (at) return vscode.commands.executeCommand('vscode.openWith', at, to, vscode.ViewColumn.Beside);
  };
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(VIEW, {
      openCustomDocument: uri => ({ uri, dispose() {} }),
      resolveCustomEditor: (doc, panel) => draw(context, doc.uri, {}, panel),
    }, { webviewOptions: { retainContextWhenHidden: true }, supportsMultipleEditorsPerDocument: true }),
    vscode.commands.registerCommand('openview.code', beside('default')),
    vscode.commands.registerCommand('openview.show', beside(VIEW)),
    vscode.commands.registerCommand('openview.forget', async () => { await context.workspaceState.update(ALLOWED, undefined); vscode.window.showInformationMessage('Each view that you open from now on asks again before it changes files.'); }),
  );
}

function draw(context: vscode.ExtensionContext, uri: vscode.Uri, values: Record<string, unknown>, panel: vscode.WebviewPanel) {
  const dist = vscode.Uri.joinPath(context.extensionUri, 'dist'), allowed = () => context.workspaceState.get<string[]>(ALLOWED, []);
  const web = panel.webview, nonce = crypto.randomBytes(16).toString('base64'), at = (f: string) => web.asWebviewUri(vscode.Uri.joinPath(dist, f));
  web.options = { enableScripts: true, localResourceRoots: [dist] };
  const folder = vscode.workspace.getWorkspaceFolder(uri);
  if (!folder) { web.html = '<p>This view is not in an open folder. Open the folder that holds the view and its files: File, Open Folder.</p>'; return; }

  const pane = servePane({
    port: { send: m => { web.postMessage(m); }, hear: f => { web.onDidReceiveMessage(f); } },
    file: uri.path, values, files: filesOf(folder),
    allowed, onAllow: what => { context.workspaceState.update(ALLOWED, [...new Set([...allowed(), what])]); },
    writers: { '@openview/dreamteamer': m => writeRecord(m, folder, vscode.Uri.joinPath(dist, 'openview-dreamteamer.mjs').fsPath) },
    // a view with no values is its file; one with values is that file for one thing, in a tab of its own
    onOpen: v => {
      const to = uri.with({ path: v.file });
      if (!Object.keys(v.values).length) return void vscode.commands.executeCommand('vscode.openWith', to, VIEW, panel.viewColumn);
      draw(context, to, v.values, vscode.window.createWebviewPanel(VIEW + '.given', path.posix.basename(v.file), panel.viewColumn ?? vscode.ViewColumn.Active, { retainContextWhenHidden: true }));
    },
    onState: s => { if (s.is === 'drawn' && panel.viewType !== VIEW) panel.title = s.title; },
  });
  panel.onDidDispose(() => pane.close());
  web.html = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}' 'wasm-unsafe-eval'; worker-src blob:; connect-src blob: ${web.cspSource}; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; font-src data:">
<style>html,body{height:100%;margin:0;padding:0}#view{height:100%}</style></head>
<body data-nonce="${nonce}" data-worker="${at('worker.js')}" data-wasm="${at('duckdb.wasm')}" data-json="${at('json.wasm')}"><div id="view"></div><script nonce="${nonce}" src="${at('inside.js')}"></script></body></html>`;
}

/** A change of a record. The command of the dreamteamer writer does it, in the Node that VS Code brings, and then ends. */
async function writeRecord(m: Message, folder: vscode.WorkspaceFolder, command: string) {
  if (folder.uri.scheme !== 'file') throw new Error('the dreamteamer writer works only on folders of this computer');
  if (m.is === 'mutate' && vscode.workspace.textDocuments.some(d => d.isDirty && d.uri.path === m.file)) throw new Error('the file is open in the editor with changes that are not saved. Save it or undo them first');
  await start(m, { node: process.execPath, command, folders: [folder.uri.fsPath], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
}

/** The files of one workspace folder, and nothing outside it. */
function filesOf(folder: vscode.WorkspaceFolder): Files {
  const root = folder.uri.path, skip = (name: string) => name.startsWith('.') || name === 'node_modules';
  const inside = (p: string) => {
    if (p !== root && !p.startsWith(root + '/')) throw new Error(`${p} is outside the open folder ${folder.name}`);
    const uri = folder.uri.with({ path: p });
    if (uri.scheme === 'file' && fs.existsSync(uri.fsPath)) {   // a link may lead out
      const real = fs.realpathSync(uri.fsPath), top = fs.realpathSync(folder.uri.fsPath);
      if (real !== top && !real.startsWith(top + path.sep)) throw new Error(`${p} is a link to a place outside the open folder ${folder.name}`);
    }
    return uri;
  };
  const list = async (uri: vscode.Uri): Promise<string[]> => (await Promise.all((await vscode.workspace.fs.readDirectory(uri)).map(async ([name, type]) => {
    const to = vscode.Uri.joinPath(uri, name);
    return skip(name) || type & vscode.FileType.SymbolicLink ? [] : type & vscode.FileType.Directory ? list(to) : [to.path];
  }))).flat();
  const kind = async (uri: vscode.Uri) => { try { return (await vscode.workspace.fs.stat(uri)).type; } catch { return 0; } };
  return {
    async read(p) { const uri = inside(p); return (await kind(uri)) & vscode.FileType.File ? new TextDecoder().decode(await vscode.workspace.fs.readFile(uri)) : null; },
    async bytes(p) { const uri = inside(p); return (await kind(uri)) & vscode.FileType.File ? new Uint8Array(await vscode.workspace.fs.readFile(uri)) : null; },   // a copy: VS Code gives a Buffer, and its messages turn a Buffer into text
    async list(p) { const uri = inside(p); return (await kind(uri)) & vscode.FileType.Directory ? list(uri) : null; },
    watch(changed) {
      const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, '**/*'));
      let paths = new Set<string>(), timer: NodeJS.Timeout | undefined;
      const on = (u: vscode.Uri) => {
        if (u.path.slice(root.length + 1).split('/').some(skip)) return;
        paths.add(u.path); clearTimeout(timer); timer = setTimeout(() => { const p = [...paths]; paths = new Set(); changed(p); }, 60);
      };
      w.onDidChange(on); w.onDidCreate(on); w.onDidDelete(on);
      return () => { clearTimeout(timer); w.dispose(); };
    },
  };
}
