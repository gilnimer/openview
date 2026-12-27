// The panel: every view of the open folders, and below each one the views it is made of. This comes from what the files
// import, in the order written there, so there is no menu to maintain. No view is run for this.
import path from 'node:path';
import * as vscode from 'vscode';
import { findImport, translate } from '@openview/engine/compile';
import { readDeclaration } from '@openview/engine/declare';
import { react } from '@openview/react/framework';
import { code } from '@openview/code/reader';
import { duckdb } from '@openview/duckdb/reader';
import { kubernetes } from '@openview/kubernetes/reader';
import { terraform } from '@openview/terraform/reader';
import { files } from '@openview/files/reader';
import { markdown } from '@openview/markdown/reader';
import { filesOf } from './files.ts';

/** `needs`: it opens only from a view that gives it these. `wrong`: why it cannot be read as a view. `made`: the views it is made of. */
type View = { title: string; uri: vscode.Uri; path: string; needs: string[]; wrong?: string; made: string[] };
type Line = { id: string; label: string; icon: string; view?: View; about?: string; inside: Line[]; above?: Line; open?: boolean };

const ENDING = '.view.tsx';
const hidden = (p: string) => p.split('/').some(n => n.startsWith('.') || n === 'node_modules');
const inFolder = (uri: vscode.Uri) => vscode.workspace.asRelativePath(uri, false);

/** The views of one folder, by their path. */
async function viewsOf(folder: vscode.WorkspaceFolder): Promise<Map<string, View>> {
  const disk = filesOf([folder]), texts = new Map<string, Promise<string | null>>(), imports = new Map<string, Promise<string[]>>();
  const read = (f: string) => { if (!texts.has(f)) texts.set(f, disk.read(f).catch(() => null)); return texts.get(f)!; };
  const importsOf = (f: string, text: string) => {
    if (!imports.has(f)) imports.set(f, (async () => {
      let asked: string[] = [];
      try { asked = translate(f, text, react.jsx).asked; } catch { /* the view that imports it says so when it opens */ }
      return (await Promise.all(asked.filter(a => /^\.{0,2}\//.test(a)).map(a => findImport(f, a, read)))).flatMap(g => (g ? [g.file] : []));
    })());
    return imports.get(f)!;
  };
  /** the views a file imports, by itself or through its parts */
  const madeOf = async (f: string): Promise<string[]> => {
    const out: string[] = [], seen = new Set([f]);
    const walk = async (g: string) => { for (const to of await importsOf(g, (await read(g)) ?? '')) { if (seen.has(to)) continue; seen.add(to); if (to.endsWith(ENDING)) out.push(to); else if (/\.[jt]sx?$/.test(to)) await walk(to); } };
    await walk(f);
    return out;
  };
  const found = (await vscode.workspace.findFiles(new vscode.RelativePattern(folder, '**/*' + ENDING), '**/node_modules/**')).filter(u => !hidden(inFolder(u)));
  return new Map(await Promise.all(found.map(async (uri): Promise<[string, View]> => {
    const v: View = { title: path.posix.basename(uri.path), uri, path: inFolder(uri), needs: [], made: await madeOf(uri.path) };
    try {
      // which writers a view names does not matter here: without them it still opens
      const d = readDeclaration(v.path, (await read(uri.path)) ?? '', [markdown, files, duckdb, terraform, kubernetes, code], [], react);
      v.title = d.title; v.needs = Object.entries(d.needs).map(([k, what]) => `${k}: ${what}`);
    } catch (e: any) { v.wrong = String(e.message ?? e); }
    return [uri.path, v];
  })));
}

async function linesOf(folder: vscode.WorkspaceFolder): Promise<Line[]> {
  const views = await viewsOf(folder), byTitle = (a: View, b: View) => a.title.localeCompare(b.title) || a.path.localeCompare(b.path);
  const alone = [...views.values()].filter(v => !v.needs.length).sort(byTitle), given = [...views.values()].filter(v => v.needs.length).sort(byTitle);
  const below = (v: View) => v.made.flatMap(f => { const m = views.get(f); return m && m !== v && !m.needs.length ? [m] : []; });
  const shown = new Set<View>();
  const line = (v: View, above: View[], id: string): Line => {
    shown.add(v);
    const l: Line = { id: `${id} > ${v.path}`, label: v.title, icon: 'window', view: v, inside: [] };
    l.inside = below(v).filter(m => !above.includes(m)).map(m => line(m, [...above, v], l.id));
    return l;
  };
  // on top: what no other view is made of. Two views that import each other have none above them: the first one goes on top
  const placed = new Set(alone.flatMap(below)), top = alone.filter(v => !placed.has(v)).map(v => line(v, [], folder.uri.toString()));
  for (const v of alone) if (!shown.has(v)) top.push(line(v, [], folder.uri.toString()));
  const folders = new Set(top.map(l => path.posix.dirname(l.view!.path)));
  for (const l of top) { l.open = true; if (folders.size > 1 && !l.view!.wrong) l.about = path.posix.dirname(l.view!.path).replace(/^\.$/, ''); }
  if (given.length) top.push({ id: `${folder.uri} > given`, label: 'Opened by other views', icon: 'folder', inside: given.map(v => ({ id: `${folder.uri} > given > ${v.path}`, label: v.title, icon: 'window', view: v, inside: [] })) });
  const above = (l: Line) => { for (const m of l.inside) { m.above = l; above(m); } };
  top.forEach(above);
  return top;
}

async function all(): Promise<Line[]> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  const lines = await Promise.all(folders.map(linesOf));
  if (folders.length < 2) return lines[0] ?? [];
  return folders.flatMap((f, i) => {
    if (!lines[i].length) return [];
    const l: Line = { id: f.uri.toString(), label: f.name, icon: 'root-folder', inside: lines[i] };
    for (const m of l.inside) { m.above = l; m.open = false; }
    return [l];
  });
}

function item(l: Line): vscode.TreeItem {
  const { Collapsed, Expanded, None } = vscode.TreeItemCollapsibleState, v = l.view;
  const i = new vscode.TreeItem(l.label, !l.inside.length ? None : l.open ? Expanded : Collapsed);
  i.id = l.id; i.description = l.about; i.iconPath = new vscode.ThemeIcon(l.icon);
  if (!v) return i;
  i.contextValue = v.needs.length ? 'given' : 'view'; i.tooltip = v.path;
  if (v.needs.length) i.tooltip = `${v.path}\nIt needs ${v.needs.join(', and ')}. A view that gives it this can open it. A click opens its code.`;
  if (v.wrong) { i.iconPath = new vscode.ThemeIcon('warning', new vscode.ThemeColor('problemsWarningIcon.foreground')); i.description = 'cannot open'; i.tooltip = `${v.path}\n${v.wrong}`; }
  i.command = { command: v.needs.length ? 'openview.line.code' : 'openview.line.open', title: 'Open', arguments: [l] };   // a wrong one says there what is wrong
  return i;
}

export function panel(editor: string): vscode.Disposable {
  const changed = new vscode.EventEmitter<void>(), watcher = vscode.workspace.createFileSystemWatcher('**/*');
  let lines: Promise<Line[]> | null = null, timer: NodeJS.Timeout | undefined;
  const top = () => (lines ??= all());
  const tree = vscode.window.createTreeView<Line>('openview.views', { showCollapseAll: true, treeDataProvider: { onDidChangeTreeData: changed.event, getTreeItem: item, getChildren: l => l?.inside ?? top(), getParent: l => l.above } });

  /** The line of the view in front is marked, and what is above it opens, as the Explorer does. */
  const follow = async () => {
    const front = (vscode.window.tabGroups.activeTabGroup.activeTab?.input as { uri?: vscode.Uri } | undefined)?.uri?.toString();
    if (!tree.visible || !front?.endsWith(ENDING) || tree.selection[0]?.view?.uri.toString() === front) return;
    const find = (ls: Line[]): Line | undefined => ls.find(l => l.view?.uri.toString() === front) ?? ls.reduce<Line | undefined>((got, l) => got ?? find(l.inside), undefined);
    const l = find(await top());
    if (l) await tree.reveal(l, { select: true, focus: false }).then(undefined, () => {});   // the lines can change at this moment
  };
  const again = () => { clearTimeout(timer); timer = setTimeout(() => { lines = null; changed.fire(); follow(); }, 200); };
  // any script can import a view. A folder that comes or goes gives one event, with no word about the files in it
  const matters = (u: vscode.Uri) => { if (/\.[jt]sx?$/.test(u.path) && !hidden(inFolder(u))) again(); };
  const comesOrGoes = (u: vscode.Uri) => { if (!path.posix.extname(u.path) && !hidden(inFolder(u))) again(); else matters(u); };
  const open = (how: string, where?: vscode.ViewColumn) => (l: Line) => vscode.commands.executeCommand('vscode.openWith', l.view!.uri, how, where ?? { preview: true });
  return vscode.Disposable.from(tree, changed, watcher, { dispose: () => clearTimeout(timer) },
    watcher.onDidChange(matters), watcher.onDidCreate(comesOrGoes), watcher.onDidDelete(comesOrGoes),
    vscode.workspace.onDidChangeWorkspaceFolders(again), vscode.window.tabGroups.onDidChangeTabs(follow), tree.onDidChangeVisibility(follow),
    vscode.commands.registerCommand('openview.line.open', open(editor)),
    vscode.commands.registerCommand('openview.line.side', open(editor, vscode.ViewColumn.Beside)),
    vscode.commands.registerCommand('openview.line.code', open('default')));
}
