// The files of one folder of this computer, over file://. Chrome answers the address of a folder with a page that has a
// line for each entry: addRow(name, address, is a folder, size, size as text, time in seconds, time as text).
import type { Files } from '@openview/engine';

const MOST_FILES = 20_000, MOST_FOLDERS = 5_000, EVERY = 1500;
type Entry = { name: string; folder: boolean; stamp: string };
const url = (path: string) => 'file://' + path.split('/').map(encodeURIComponent).join('/');

/** The entries of one folder, or null when there is none, or when Chrome may not open it. */
async function entries(folder: string): Promise<Entry[] | null> {
  let page: string;
  try { const r = await fetch(url(folder) + '/', { cache: 'no-store', signal: AbortSignal.timeout(5000) }); if (r.status) return null; page = await r.text(); } catch { return null; }   // a folder answers with status 0, a file with 200
  const out: Entry[] = [], now = Date.now();
  for (const [, row] of page.matchAll(/<script>addRow\((.*?)\);<\/script>/g)) {
    const [name, , isFolder, size, , time] = JSON.parse(`[${row}]`);
    if (!Number.isFinite(size) || !Number.isFinite(time)) throw new Error('This version of Chrome lists folders in a way that this extension does not know');
    if (String(name).startsWith('.') || name === 'node_modules') continue;
    // the time has whole seconds: a file of this moment can change again and look the same, so it counts as changed once more
    out.push({ name, folder: !!isFolder, stamp: now - time * 1000 < 2500 ? `now ${now}` : `${time} ${size}` });
  }
  return out;
}

/** Every file below a folder, with its stamp. */
async function walk(top: string): Promise<Map<string, string> | null> {
  const first = await entries(top), out = new Map<string, string>();
  if (!first) return null;
  let level = [{ at: top, list: first, above: new Set<string>() }], folders = 0;
  while (level.length) {
    const next: Promise<typeof level[number] | null>[] = [];
    for (const { at, list, above } of level) {
      const same = JSON.stringify(list.map(e => [e.name, e.folder]));
      if (list.length && above.has(same)) continue;   // a link back to a folder above
      const chain = new Set(above).add(same);
      for (const e of list) {
        const path = `${at}/${e.name}`;
        if (!e.folder) out.set(path, e.stamp);
        else next.push(entries(path).then(list => { if (!list) throw new Error(`Chrome could not open the folder ${path}`); return { at: path, list, above: chain }; }));
      }
    }
    if ((folders += next.length) > MOST_FOLDERS || out.size > MOST_FILES) { Promise.allSettled(next); throw new Error(`${top} has more than ${MOST_FILES} files or ${MOST_FOLDERS} folders`); }
    level = (await Promise.all(next)).filter(x => x != null);
  }
  return out;
}

/** Refuses each path that is not in the folder. */
export const within = (root: string) => (p: string) => { if (p !== root && !p.startsWith(root + '/')) throw new Error(`${p} is outside ${root}, the folder that this view may read`); };

/** The files of a list that a reader gets: without names that start with a dot, and without node_modules. */
export const shown = (folder: string, files: string[]) => files.filter(f => !/\/(\.|node_modules(\/|$))/.test(f.slice(folder.length)));

export function filesOf(root: string): Files & { /** looks for changes at once, not at the next turn */ lookNow(): void } {
  let hurry = () => {};
  const inside = within(root);
  const text = async (p: string) => { try { const r = await fetch(url(p), { cache: 'no-store' }); return r.status === 200 ? await r.text() : null; } catch { return null; } };
  // what the view has seen, to find what changed since
  const seen = new Map<string, string | null>(), lists = new Map<string, Map<string, string> | null>();
  return {
    lookNow: () => hurry(),
    async read(p) { inside(p); const t = await text(p); seen.set(p, t); return t; },
    async bytes(p) { inside(p); try { const r = await fetch(url(p), { cache: 'no-store' }); return r.status === 200 ? new Uint8Array(await r.arrayBuffer()) : null; } catch { return null; } },
    async list(p) { inside(p); const l = await walk(p); lists.set(p, l); return l && [...l.keys()]; },
    watch(changed) {
      let on = true;
      (async () => {
        while (on) {
          await new Promise<void>(r => { hurry = r; setTimeout(r, EVERY); });
          if (document.hidden) continue;
          const paths = new Set<string>();
          for (const [p, old] of [...lists]) {
            const now = await walk(p).catch(() => old);   // a folder that does not open for a moment: the next look tells
            for (const k of new Set([...old?.keys() ?? [], ...now?.keys() ?? []])) if (old?.get(k) !== now?.get(k)) paths.add(k);
            if (!old !== !now) paths.add(p);
            if (lists.get(p) === old) lists.set(p, now);
          }
          const listed = (p: string) => [...lists.keys()].some(l => p.startsWith(l + '/'));
          await Promise.all([...seen].filter(([p]) => !listed(p)).map(async ([p, old]) => { const now = await text(p); if (now !== old) { seen.set(p, now); paths.add(p); } }));
          if (on && paths.size) changed([...paths]);
        }
      })();
      return () => { on = false; };
    },
  };
}
