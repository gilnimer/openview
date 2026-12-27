// Runs in Node. It changes a record with `store.set` of the project's own dreamteamer, makes one with `store.add`, and
// never writes a file itself.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import type { Message } from './messages.ts';

const real = (p: string) => { try { return fs.realpathSync(p); } catch { throw new Error(`there is no ${p}`); } };
const isIn = (p: string, folder: string) => p === folder || p.startsWith(folder + path.sep);
const plain = (v: unknown) => JSON.stringify(v == null || v === '' ? null : v);
/** A time as a number: a view shows 2026-03-05 08:00:00, in UTC, for a file that says 2026-03-05T10:00:00+02:00. */
const time = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}.*)?$/.test(v) ? Date.parse(v.length === 10 || /(Z|[+-]\d{2}:?\d{2})$/i.test(v.slice(11)) ? v.replace(' ', 'T') : v.replace(' ', 'T') + 'Z') : NaN);
/** No field, null and an empty text are the same. */
const same = (a: unknown, b: unknown) => plain(a) === plain(b) || time(a) === time(b);

/** Does what the message asks, in a project that is inside one of `folders`. Gives the file that it made, if it made one.
 *  Throws a sentence when it refuses. */
export async function answer(m: Message, folders: string[]): Promise<string | undefined> {
  if (process.platform === 'win32') throw new Error('the dreamteamer writer does not work on Windows yet');
  if (!['ready', 'mutate', 'create'].includes(m?.is) || typeof m.folder !== 'string') throw new Error('the message is not one that this writer knows');
  const folder = real(m.folder), top = folders.map(real).find(f => isIn(folder, f));
  if (!top) throw new Error(`${m.folder} is not in a folder that this writer may change. It may change: ${folders.join(', ') || 'none'}`);

  let root = folder;
  while (!fs.existsSync(path.join(root, '.dreamteamer/manifest.yaml'))) {
    if (root === top) throw new Error(`${m.folder} is not in a dreamteamer project: no folder from it up to ${top} has .dreamteamer/manifest.yaml. In a new copy of a project, run: npx dreamteamer compile`);
    root = path.dirname(root);
  }
  let at: string;
  try { at = createRequire(path.join(root, 'package.json')).resolve('dreamteamer/records'); } catch { throw new Error(`dreamteamer is not installed in ${root}. Run npm install there`); }
  const lib = await import(pathToFileURL(at).href);
  if (lib.apiVersion !== 1) throw new Error(`the dreamteamer of ${root} has apiVersion ${lib.apiVersion}, and this writer knows 1`);

  const store = new lib.Store({ root });
  const holds = (d: any) => { if (lib.isRuntime(d)) return false; try { return fs.realpathSync(store.dir(d)) === folder; } catch { return false; } };
  const collection: string | undefined = [...store.descriptors.values()].find(holds)?.name;
  if (!collection) throw new Error(`${m.folder} is not the folder of a collection of ${root}`);
  store.writableDescriptor(collection);
  if (m.is === 'ready') return;
  const lock = store.withWriteLock;
  if (typeof lock !== 'function') throw new Error(`the dreamteamer of ${root} has no withWriteLock, and this writer needs it`);
  /** Looks one time more when dreamteamer has the lock and did not write yet: another program can write before that. */
  const lookFirst = (look: () => void) => { let looked = false; store.withWriteLock = (write: () => unknown) => lock.call(store, () => { if (!looked) look(); looked = true; return write(); }); };

  if (m.is === 'create') {
    const fields = m.fields && typeof m.fields === 'object' && !Array.isArray(m.fields) ? Object.fromEntries(Object.entries(m.fields).filter(([, v]) => v != null && v !== '')) : {};
    if (!Object.keys(fields).length) throw new Error('the message has no fields');
    // `add` looks if there is such a record before it has the lock, and would then write over one that is new
    let to = '';
    const filePath = store.filePath;
    store.filePath = (...a: unknown[]) => (to = filePath.apply(store, a));
    lookFirst(() => { if (!to || fs.existsSync(to)) throw new Error('a record with this name was made at the same moment. Nothing was written'); });
    const { file } = store.add(collection, fields);
    return isIn(file, folder) ? path.join(m.folder, path.relative(folder, file)) : file;   // the folder as the view knows it, also when it is a link
  }

  if (typeof m.file !== 'string' || !m.change || typeof m.change !== 'object' || !Object.keys(m.change).length) throw new Error('the message has no file or no change');
  const file = real(m.file), id = [...(store.ids(collection) as Map<string, string>)].find(([, f]) => path.basename(f) === path.basename(file) && real(f) === file)?.[0];
  if (!id) throw new Error(`${m.file} is not a record of ${collection}`);
  // `set` does not look if the record changed after the view read it, so this does: here for each field, and again for
  // the whole file when `set` has the lock, because another program can write between the two
  const before = fs.readFileSync(file, 'utf8'), { fields } = store.read(collection, id);
  for (const [field, v] of Object.entries(m.change)) {
    if (v?.from === undefined || v?.to === undefined) throw new Error(`the change of ${field} needs from and to`);
    if (!same(fields[field], v.from)) throw new Error(`${field} is ${plain(fields[field])} in the file now, and the view showed ${plain(v.from)}. Nothing was written`);
  }
  lookFirst(() => { if (fs.readFileSync(file, 'utf8') !== before) throw new Error('the file changed at the same moment. Nothing was written'); });
  store.set(collection, id, Object.fromEntries(Object.entries(m.change).map(([k, v]) => [k, v.to])));
}
