// The reader itself, for the software that runs the engine.
import type { Files, Program, Reader } from '@openview/engine';
import { readKubernetes, type Render, type Tables } from './read.ts';
import { Repo } from './repo.ts';
import { TABLES, type KubernetesOptions, type KubernetesTable } from './tables.ts';

/** files that no manifest and no chart uses as text */
const NOT_TEXT = /\.(png|jpe?g|gif|webp|avif|ico|pdf|zip|gz|tar|woff2?|ttf|otf|mp[34]|mov|webm|wasm|jar|exe|so|dylib)$/i;
type Texts = Map<string, string>;
type Repository = { texts: Texts; archives: Map<string, Uint8Array> };

async function open(files: Files, at: string): Promise<Repository> {
  const all = await files.list(at);
  if (!all) throw new Error(`There is no folder ${at}`);
  const texts: Texts = new Map(), archives: Repository['archives'] = new Map();
  await Promise.all(all.map(async f => {
    const rel = f.slice(at === '/' ? 1 : at.length + 1);
    if (/(^|\/)charts\/[^/]+\.tgz$/.test(rel)) { const b = await files.bytes(f); if (b) archives.set(rel, b); }   // a chart that another chart holds
    else if (!NOT_TEXT.test(rel)) { const t = await files.read(f); if (t != null) texts.set(rel, t); }
  }));
  return { texts, archives };
}

/** Helm and Kustomize, in a worker, so that the page does not wait for them. */
function start(program: Program): { load(r: Repository): Promise<unknown> } & Render {
  const url = URL.createObjectURL(new Blob([program.worker], { type: 'text/javascript' })), worker = new Worker(url), waiting = new Map<number, { ok(v: any): void; no(e: Error): void }>();
  let count = 0;
  const end = (e: Error) => { for (const w of waiting.values()) w.no(e); waiting.clear(); };
  worker.onmessage = ({ data }) => { const w = waiting.get(data.id), out = JSON.parse(data.out); waiting.delete(data.id); URL.revokeObjectURL(url); out.error ? w?.no(new Error(out.error)) : w?.ok(out.ok); };
  worker.onerror = e => end(new Error(`Helm and Kustomize stopped: ${e.message}`));
  worker.postMessage({ program: program.wasm });
  const call = (name: string, input: string) => new Promise<any>((ok, no) => { waiting.set(++count, { ok, no }); worker.postMessage({ id: count, call: name, input }); });
  const base64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
  return {
    load: r => call('load', JSON.stringify({ Text: Object.fromEntries(r.texts), Bytes: Object.fromEntries([...r.archives].map(([f, b]) => [f, base64(b)])) })),
    kustomize: path => call('kustomize', JSON.stringify({ path })), helm: chart => call('helm', JSON.stringify(chart)), sum: text => call('sum', text),
  };
}

const same = (a: Repository, b: Repository) => a.texts.size === b.texts.size && a.archives.size === b.archives.size && [...a.texts].every(([f, t]) => b.texts.get(f) === t)
  && [...a.archives].every(([f, x]) => { const y = b.archives.get(f); return y?.length === x.length && x.every((v, i) => v === y[i]); });

let running: ReturnType<typeof start> | null = null, last: Promise<unknown> = Promise.resolve();
/** What each repository gave, as long as its files are the same: a change of another file does not build it again. */
const built = new Map<string, { of: Repository; gave: { tables: Tables; gaps: any[] } }>();

export const kubernetes: Reader = {
  name: '@openview/kubernetes',
  read: {
    async kubernetes({ files, path, once, program }, folder: string, table: KubernetesTable, options: KubernetesOptions) {
      if (!Object.hasOwn(TABLES, table ?? '')) throw new Error(`kubernetes() has no table ${table}. It has: ${Object.keys(TABLES).join(', ')}`);
      if (!Object.keys(options?.clusters ?? {}).length) throw new Error(`kubernetes() needs the folder that each cluster starts from: { clusters: { prod: 'clusters/prod' } }`);
      const at = path(folder), key = JSON.stringify([at, options]);
      const { tables, gaps } = await once(key, async () => {
        const repository = await open(files, at), had = built.get(key);
        if (had && same(had.of, repository)) return had.gave;
        running ??= start(await program('kubernetes'));
        const render = running;
        // one repository at a time: the worker holds the files of one
        const turn = last.then(async () => { await render.load(repository); return readKubernetes(new Repo(repository.texts, [...repository.archives.keys()]), at, options, render); });
        last = turn.catch(() => {});
        const gave = await turn;
        built.set(key, { of: repository, gave });
        return gave;
      });
      return { ...tables[table], gaps };
    },
  },
};
