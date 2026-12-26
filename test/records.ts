// A copy of the example with records, for tests that change it.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
/** A person can click in the example, and its files then change. The tests start from these values. */
const START: Record<string, [status: string, owner: string]> = { 'move-servers': ['to-do', 'omar'], 'order-desks': ['doing', 'dana'], 'pick-movers': ['done', 'dana'], 'plant-tree': ['to-do', 'dana'], 'set-up-network': ['doing', 'omar'], 'sign-lease': ['done', 'lea'], 'tell-suppliers': ['to-do', 'lea'] };
export function copyExample(to: string) {
  fs.cpSync(path.join(ROOT, 'examples/records'), to, { recursive: true, filter: f => !/node_modules|\.dreamteamer$/.test(f) });
  for (const [id, [status, owner]] of Object.entries(START)) {
    const f = path.join(to, `data/tasks/${id}.task.md`);
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^status: .*/m, `status: ${status}`).replace(/^owner: .*\n/m, '').replace(/^status: .*/m, s => `${s}\nowner: people/${owner}`));
  }
}
export function records() {
  const folder = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'openview-')), root = path.join(folder, 'records');
  copyExample(root);
  fs.mkdirSync(path.join(root, 'node_modules'));
  fs.symlinkSync(path.join(ROOT, 'node_modules/dreamteamer'), path.join(root, 'node_modules/dreamteamer'));
  const dt = (...a: string[]) => execFileSync(process.execPath, [path.join(ROOT, 'node_modules/dreamteamer/bin/dreamteamer.js'), ...a], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  dt('compile'); dt('relations', 'rebuild', 'people');
  const at = (f: string) => path.join(root, f), read = (f: string) => fs.readFileSync(at(f), 'utf8');
  /** all records, to see that nothing changed */
  const all = () => ['tasks', 'people'].flatMap(c => fs.readdirSync(at('data/' + c)).sort().map(f => `${f}\n${read(`data/${c}/${f}`)}`)).join('\n');
  return { folder, root, at, read, all, dt, remove: () => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
}
