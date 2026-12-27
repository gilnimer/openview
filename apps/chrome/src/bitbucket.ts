// The files of one repository on Bitbucket, all from one commit. The path of a file is the path in its raw address:
// /workspace/repository/raw/main/views/board.view.tsx. Everything goes through bitbucket.org, where the person is signed in,
// so a private repository needs nothing more. Each question to Bitbucket takes half a second or more, so the repository comes as
// one download. Only when it is large, a view gets its files one by one.
import type { Files } from '@openview/engine';
import { shown, within } from './files.ts';
import { unpack } from './unpack.ts';
import { address, asker } from './web.ts';

export const BITBUCKET = 'https://bitbucket.org';
const API = BITBUCKET + '/!api/2.0/repositories', MOST_FILES = 5000, MOST_BYTES = 20_000_000, get = asker('Bitbucket', { credentials: 'include' });
const query = (q: Record<string, string>) => '?' + new URLSearchParams(q);

/** An answer as JSON, or null when Bitbucket shows nothing there. */
async function ask<T>(url: string, cache: RequestCache): Promise<T | null> {
  const r = await get(url, { cache });
  if (r.status === 404) return null;
  if (r.status === 429) throw new Error('Bitbucket takes no more questions for now. Try again later');
  if (!r.ok) throw new Error(`Bitbucket could not list the files: it answered ${r.status}`);
  return r.json();
}

/** The branch, the tag or the commit in an address: how it is written there, and its commit. */
async function versionOf(repository: string, rest: string[]): Promise<{ written: string; commit: string }> {
  if (/^[0-9a-f]{40}$/.test(rest[0])) return { written: rest[0], commit: rest[0] };
  // a name can have a / in it, and the address does not say where it ends: ask for each name that it can be
  const names = rest.slice(0, -1).map((_, i) => rest.slice(0, i + 1).join('/'));
  const found = await ask<{ values: { name: string; target: { hash: string } }[] }>(`${API}${address(repository)}/refs${query({ q: names.map(n => `name=${JSON.stringify(n)}`).join(' OR '), fields: 'values.name,values.target.hash' })}`, 'no-cache');
  if (!found) throw new Error(`Bitbucket shows you no repository ${repository.slice(1)}. If it is private, sign in to bitbucket.org in this browser`);
  if (found.values.length !== 1) throw new Error(`${repository.slice(1)} has ${found.values.length ? 'more than one' : 'no'} branch or tag for ${rest.join('/')}`);
  return { written: found.values[0].name, commit: found.values[0].target.hash };
}

/** Where the files come from. The paths begin in the repository. */
type From = { bytes(path: string): Promise<Uint8Array | null>; /** every file in a folder and below it */ list(folder: string): Promise<string[] | null> };

/** The whole repository as one download, or null when it is large. Chrome keeps one commit of each repository. */
async function download(repository: string, commit: string): Promise<From | null> {
  const start = `${BITBUCKET}${address(repository)}/get/`, url = `${start}${commit}.tar.gz`, large = `large ${repository}`;
  if (sessionStorage.getItem(large)) return null;
  const kept = await caches.open('bitbucket');
  let packed = await (await kept.match(url))?.arrayBuffer();
  if (!packed) {
    const r = await get(url);
    if (!r.ok) throw new Error(`Bitbucket did not give the files of ${repository.slice(1)}: it answered ${r.status}`);
    if (Number(r.headers.get('content-length')) > MOST_BYTES) { r.body!.cancel(); sessionStorage.setItem(large, 'yes'); return null; }
    packed = await r.arrayBuffer();
    for (const old of await kept.keys()) if (old.url.startsWith(start)) await kept.delete(old);
    await kept.put(url, new Response(packed));
  }
  const files = await unpack(packed), names = [...files.keys()];
  return {
    bytes: async p => files.get(p)?.slice() ?? null,
    async list(folder) { const below = names.filter(f => f.startsWith(folder && folder + '/')); return below.length ? below : null; },
  };
}

/** Each file by itself, and the lists of the folders that a view names. A commit does not change, so what Chrome has of it stays right. */
function oneByOne(repository: string, commit: string): From {
  const known = new Set<string>(), asked = new Map<string, Promise<any>>();
  const once = <T>(what: string, ask: () => Promise<T>): Promise<T> => { if (!asked.has(what)) asked.set(what, ask()); return asked.get(what)!; };
  const list = (folder: string, depth: number) => once(`${depth} ${folder}`, async () => {
    const out: string[] = [];
    let next: string | undefined = `${API}${address(`${repository}/src/${commit}/${folder && folder + '/'}`)}${query({ q: 'type="commit_file"', max_depth: String(depth), pagelen: '100', fields: 'values.path,values.attributes,next' })}`;
    while (next) {
      const page: { values: { path: string; attributes: string[] }[]; next?: string } | null = await ask(next, 'force-cache');
      if (!page) return null;
      for (const v of page.values) if (!v.attributes.includes('link')) { out.push(v.path); known.add(v.path); }   // a link has a text, not its file
      if (out.length > MOST_FILES) throw new Error(`${folder || repository.slice(1)} has more than ${MOST_FILES} files, and Bitbucket lists 100 at a time. Clone the repository, and open the view from your computer`);
      next = page.next;
    }
    return out;
  });
  return {
    list: folder => list(folder, 100),
    async bytes(p) {
      // a view asks for ../page, then for ../page.tsx: one list of the folder answers for all that is not there
      if (!known.has(p)) await list(p.slice(0, Math.max(0, p.lastIndexOf('/'))), 1);
      if (!known.has(p)) return null;
      return (await once(p, async () => {
        const r = await get(BITBUCKET + address(`${repository}/raw/${commit}/${p}`), { cache: 'force-cache' });
        if (!r.ok) throw new Error(`Bitbucket did not give ${p}: it answered ${r.status}`);
        return new Uint8Array(await r.arrayBuffer());
      })).slice();
    },
  };
}

export async function bitbucketFiles(file: string): Promise<Files> {
  const [, workspace, name, , ...rest] = file.split('/'), repository = `/${workspace}/${name}`;
  const { written, commit } = await versionOf(repository, rest), root = `${repository}/raw/${written}`, inside = within(root);
  const from = await download(repository, commit) ?? oneByOne(repository, commit);
  const short = (p: string) => { inside(p); return p.slice(root.length + 1); };
  const bytes = async (p: string) => from.bytes(short(p));
  return {
    bytes,
    async read(p) { const b = await bytes(p); return b && new TextDecoder().decode(b); },
    async list(p) { const files = await from.list(short(p)); return files && shown(p, files.map(f => `${root}/${f}`)); },
  };
}
