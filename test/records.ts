// A copy of the example with records, for tests that change it.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
export function records() {
  const folder = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'openview-')), root = path.join(folder, 'records');
  fs.cpSync(path.join(ROOT, 'examples/records'), root, { recursive: true, filter: f => !/node_modules|\.dreamteamer$/.test(f) });
  fs.mkdirSync(path.join(root, 'node_modules'));
  fs.symlinkSync(path.join(ROOT, 'node_modules/dreamteamer'), path.join(root, 'node_modules/dreamteamer'));
  const dt = (...a: string[]) => execFileSync(process.execPath, [path.join(ROOT, 'node_modules/dreamteamer/bin/dreamteamer.js'), ...a], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  dt('compile');
  const at = (f: string) => path.join(root, f), read = (f: string) => fs.readFileSync(at(f), 'utf8');
  /** all records, to see that nothing changed */
  const all = () => ['tasks', 'people'].flatMap(c => fs.readdirSync(at('data/' + c)).sort().map(f => `${f}\n${read(`data/${c}/${f}`)}`)).join('\n');
  return { folder, root, at, read, all, dt, remove: () => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
}
