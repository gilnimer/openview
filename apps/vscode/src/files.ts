// How the engine and the panel read a workspace folder.
import fs from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import type { Files } from '@openview/engine';

/** The files of one workspace folder, and nothing outside it. */
export function filesOf(folder: vscode.WorkspaceFolder): Files {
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
