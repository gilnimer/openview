// The files of one public repository on GitHub, all from one commit. The path of a file is the path in its raw address:
// /owner/repository/refs/heads/main/views/board.view.tsx. GitHub's API lists the files, and the raw addresses give them.
import type { Files } from '@openview/engine';
import { shown, within } from './files.ts';
import { address, asker } from './web.ts';

export const GITHUB = 'https://raw.githubusercontent.com';
const API = 'https://api.github.com/repos', get = asker('GitHub');

async function ask<T>(path: string, none: string, cache?: RequestCache): Promise<T> {
  const r = await get(API + path, { cache });
  if (r.ok) return r.json();
  if (r.status === 404) throw new Error(none);
  if (r.headers.get('x-ratelimit-remaining') === '0') throw new Error(`GitHub answers ${r.headers.get('x-ratelimit-limit')} questions in an hour when nobody is signed in, and they are used. Try again after ${new Date(Number(r.headers.get('x-ratelimit-reset')) * 1000).toLocaleTimeString()}`);
  throw new Error(`GitHub could not list the files of the repository: it answered ${r.status}`);
}

/** The branch, the tag or the commit in an address: how it is written there, what lists its files, and what gives them. */
async function versionOf(repository: string, rest: string[]): Promise<{ written: string; lists: string; gives: string }> {
  if (/^[0-9a-f]{40}$/.test(rest[0])) return { written: rest[0], lists: rest[0], gives: rest[0] };
  const full = rest[0] === 'refs', kinds = full ? [rest[1]] : ['heads', 'tags'], names = full ? rest.slice(2) : rest;
  for (const kind of kinds) {
    // a name can have a / in it, and the address does not say where it ends: GitHub gives each name that begins like this
    const found = await ask<{ ref: string; object: { type: string; sha: string } }[]>(`${repository}/git/matching-refs/${kind}/${encodeURIComponent(names[0])}`, `GitHub has no public repository ${repository.slice(1)}`);
    for (const { ref, object } of found) {
      const name = ref.slice(`refs/${kind}/`.length);
      // a branch moves, so its files come from its commit. A tag can have an object of its own, which gives no files
      if (names.join('/').startsWith(name + '/')) return { written: full ? ref : name, lists: object.sha, gives: object.type === 'commit' ? object.sha : ref };
    }
  }
  throw new Error(`${repository.slice(1)} has no branch or tag for ${names.join('/')}`);
}

export async function gitHubFiles(file: string): Promise<Files> {
  const [, owner, name, ...rest] = file.split('/'), repository = `/${owner}/${name}`;
  const { written, lists, gives } = await versionOf(repository, rest), root = `${repository}/${written}`;
  const { tree, truncated } = await ask<{ tree: { path: string; type: string; mode: string }[]; truncated: boolean }>(`${repository}/git/trees/${lists}?recursive=1`, `${repository.slice(1)} has no commit ${lists}`, 'force-cache');
  if (truncated) throw new Error(`${repository.slice(1)} has too many files: GitHub does not list them all. Clone it, and open the view from your computer`);
  const all = new Set(tree.filter(t => t.type === 'blob' && t.mode !== '120000').map(t => `${root}/${t.path}`));   // 120000 is a link: GitHub gives its text, not its file
  const inside = within(root);
  const read = async (p: string) => {
    inside(p);
    if (!all.has(p)) return null;
    const r = await get(GITHUB + address(`${repository}/${gives}${p.slice(root.length)}`));
    if (!r.ok) throw new Error(`GitHub did not give ${p}: it answered ${r.status}`);
    return r;
  };
  return {
    read: async p => (await read(p))?.text() ?? null,
    bytes: async p => { const r = await read(p); return r && new Uint8Array(await r.arrayBuffer()); },
    async list(p) {
      inside(p);
      const below = [...all].filter(f => f.startsWith(p + '/'));
      return below.length ? shown(p, below) : null;
    },
  };
}
