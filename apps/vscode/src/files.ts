// How the engine and the panel read the folders of a workspace.
import fs from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import type { Files } from '@openview/engine';

/** The files of these workspace folders, and nothing outside them. */
export function filesOf(folders: readonly vscode.WorkspaceFolder[]): Files {
  const open = folders.length === 1 ? `the open folder ${folders[0].name}` : `the open folders ${folders.map(f => f.name).join(', ')}`, skip = (name: string) => name.startsWith('.') || name === 'node_modules';
  const inside = (p: string) => {
    const folder = folders.find(f => p === f.uri.path || p.startsWith(f.uri.path + '/'));
    if (!folder) throw new Error(`${p} is outside ${open}`);
    const uri = folder.uri.with({ path: p });
    if (uri.scheme === 'file' && fs.existsSync(uri.fsPath)) {   // a link may lead out
      const real = fs.realpathSync(uri.fsPath), tops = folders.map(f => fs.realpathSync(f.uri.fsPath));
      if (!tops.some(top => real === top || real.startsWith(top + path.sep))) throw new Error(`${p} is a link to a place outside ${open}`);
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
      let paths = new Set<string>(), timer: NodeJS.Timeout | undefined;
      const on = (folder: vscode.WorkspaceFolder) => (u: vscode.Uri) => {
        if (u.path.slice(folder.uri.path.length + 1).split('/').some(skip)) return;
        paths.add(u.path); clearTimeout(timer); timer = setTimeout(() => { const p = [...paths]; paths = new Set(); changed(p); }, 60);
      };
      const watchers = folders.map(f => {
        const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(f, '**/*'));
        w.onDidChange(on(f)); w.onDidCreate(on(f)); w.onDidDelete(on(f));
        return w;
      });
      return () => { clearTimeout(timer); watchers.forEach(w => w.dispose()); };
    },
  };
}
