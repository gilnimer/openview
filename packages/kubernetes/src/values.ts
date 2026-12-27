// Where each value of a HelmRelease was set. Kustomize builds a release from its file and the patches applied to
// it; Flux gives the chart its values from the chart's values.yaml (or the release's valuesFiles), its valuesFrom
// ConfigMaps and its spec.values, each over the one before. This replays that on the YAML itself, so every value
// keeps the file and line that set it, and a row a chart makes can cite the line of the value it is about.
import YAML, { LineCounter, isAlias, isMap, isScalar, isSeq } from 'yaml';
import { join, type Repo } from './repo.ts';

export type At = { file: string; line: number };
/** A value with where it was set: a scalar, or a list or map of located values. */
type N = { at: At; v: any; block?: boolean };
type Res = { kind: string; names: string[]; namespace: string | null; group: string; body: N };
/** A value of a release's final values: its path, the scalar, and where it was set. */
export type Leaf = { path: string[]; value: unknown; at: At };

const isObj = (v: unknown): v is Record<string, N> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Each document of a text as a located value. `shift` turns a line of the text into the line of `file`. */
function locate(file: string, text: string, shift = (l: number) => l): N[] {
  const lc = new LineCounter();
  return YAML.parseAllDocuments(text, { lineCounter: lc }).filter(d => !d.errors.length && d.contents).map(d => {
    const go = (n: any, line: number): N => {
      if (isAlias(n)) n = n.resolve(d);
      const at = { file, line: n?.range ? shift(lc.linePos(n.range[0]).line) : line };
      if (isMap(n)) {
        const o: Record<string, N> = {};
        for (const p of n.items as any[]) o[String(isScalar(p.key) ? p.key.value : p.key)] = go(p.value, p.key?.range ? shift(lc.linePos(p.key.range[0]).line) : at.line);
        return { at, v: o };
      }
      if (isSeq(n)) return { at, v: n.items.map((i: any) => go(i, at.line)) };
      return { at, v: isScalar(n) ? n.value : null, ...(n?.type === 'BLOCK_LITERAL' ? { block: true } : {}) };
    };
    return go(d.contents, 1);
  });
}
const plain = (n: N | undefined): any => (!n ? undefined : Array.isArray(n.v) ? n.v.map(plain) : isObj(n.v) ? Object.fromEntries(Object.entries(n.v).map(([k, x]) => [k, plain(x)])) : n.v);
/** The documents a located string holds: a block literal keeps its lines, any other string sits on its own line. */
const inner = (n: N) => locate(n.at.file, String(n.v ?? ''), l => (n.block ? n.at.line + l : n.at.line));

/** Maps merge; anything else replaces; null removes (a strategic merge patch on a resource with no schema, and Helm's values). */
function merge(base: N | undefined, patch: N): N {
  if (!base || !isObj(base.v) || !isObj(patch.v)) return patch;
  const out = { ...base.v };
  for (const [k, n] of Object.entries(patch.v)) { if (k.startsWith('$')) continue; if (n.v === null) delete out[k]; else out[k] = merge(out[k], n); }
  return { at: base.at, v: out };
}
function jsonPatch(doc: N, ops: N[]) {
  const ptr = (p: unknown) => String(p ?? '').split('/').slice(1).map(s => s.replace(/~1/g, '/').replace(/~0/g, '~'));
  const get = (keys: string[]) => keys.reduce<N | undefined>((n, k) => (n == null ? undefined : (n.v as any)?.[k]), doc);
  const set = (keys: string[], value: N, insert: boolean) => {
    const parent = get(keys.slice(0, -1)), k = keys[keys.length - 1];
    if (!parent || k == null) return;
    if (Array.isArray(parent.v)) { const i = k === '-' ? parent.v.length : Number(k); parent.v.splice(i, insert ? 0 : 1, value); }
    else if (isObj(parent.v)) parent.v[k] = value;
  };
  const del = (keys: string[]) => {
    const parent = get(keys.slice(0, -1)), k = keys[keys.length - 1];
    if (Array.isArray(parent?.v)) parent.v.splice(Number(k), 1); else if (isObj(parent?.v)) delete parent.v[k];
  };
  for (const op of ops) {
    const o = isObj(op.v) ? op.v : {}, kind = o.op?.v, p = ptr(o.path?.v);
    if (kind === 'add' || kind === 'replace') set(p, o.value ?? { at: op.at, v: null }, kind === 'add');
    else if (kind === 'remove') del(p);
    else if (kind === 'copy' || kind === 'move') { const from = ptr(o.from?.v), n = get(from); if (n) { if (kind === 'move') del(from); set(p, structuredClone(n), true); } }
  }
}

const release = (body: N): Res | null => {
  const v = isObj(body.v) ? body.v : null, md = v?.metadata?.v;
  if (v?.kind?.v !== 'HelmRelease' || !isObj(md)) return null;
  return { kind: 'HelmRelease', names: [String(md.name?.v ?? '')], namespace: md.namespace?.v ?? null, group: String(v.apiVersion?.v ?? '').split('/')[0], body };
};
const rename = (r: Res, name: string) => { const md = (r.body.v as any).metadata; md.v.name = { at: md.v.name?.at ?? md.at, v: name }; r.names.unshift(name); };

/** The HelmReleases a folder builds, as kustomize builds them: resources first, then components, then its own patches. */
function build(repo: Repo, rel: string, acc: Res[] = [], chain: string[] = []): Res[] {
  if (chain.includes(rel)) return acc;
  chain = [...chain, rel];
  const read = (f: string) => locate(f, repo.read(f));
  const kf = repo.kustomization(rel);
  if (!kf) { for (const f of repo.yaml(rel)) acc.push(...read(f).map(release).filter((r): r is Res => !!r)); return acc; }
  const [k] = read(kf);
  const kv: Record<string, N> = k && isObj(k.v) ? k.v : {};
  const list = (key: string): N[] => (Array.isArray(kv[key]?.v) ? kv[key].v : []);
  const file = (p: unknown) => {
    if (typeof p !== 'string' || /^[a-z]+:\/\//.test(p)) return null;
    const r = join(rel, p);
    return r.startsWith('..') || !repo.has(r) ? null : r;
  };
  for (const n of [...list('resources'), ...list('bases')]) {
    const r = file(n.v);
    if (r && repo.isFolder(r)) acc.push(...build(repo, r, [], chain));
    else if (r) acc.push(...read(r).map(release).filter((x): x is Res => !!x));
  }
  for (const n of list('components')) { const r = file(n.v); if (r) build(repo, r, acc, chain); }

  const docsOf = (n: N | undefined, at: unknown) => (n ? inner(n) : file(at) ? read(file(at)!) : []);
  const matches = (r: Res, t: Record<string, N> | null, by?: N) => {
    if (t) {
      const re = (x: N | undefined, s: string | null) => !x || new RegExp(`^(?:${x.v})$`).test(s ?? '');
      return (!t.kind || t.kind.v === r.kind) && (!t.group || t.group.v === r.group) && r.names.some(n => re(t.name, n)) && re(t.namespace, r.namespace) && labelled(r, t.labelSelector?.v);
    }
    const md = isObj(by?.v) && isObj(by!.v.metadata?.v) ? by!.v.metadata.v : {};
    return (by!.v as any).kind?.v === r.kind && r.names.includes(String(md.name?.v)) && (!md.namespace || md.namespace.v === r.namespace);
  };
  const apply = (docs: N[], target: Record<string, N> | null) => {
    if (docs.length === 1 && Array.isArray(docs[0].v)) { for (const r of acc) if (target && matches(r, target)) jsonPatch(r.body, docs[0].v); }
    else for (const d of docs) for (const r of acc) if (target ? matches(r, target) : matches(r, null, d)) r.body = merge(r.body, d);
    // a JSON patch may rename: a later patch finds the release by its new name or any it had
    for (const r of acc) { const name = String((r.body.v as any).metadata?.v?.name?.v ?? ''); if (name && name !== r.names[0]) r.names.unshift(name); }
  };
  const target = (n: N | undefined) => (n && isObj(n.v) ? n.v : null);
  for (const n of list('patchesStrategicMerge')) apply(typeof n.v === 'string' && file(n.v) ? read(file(n.v)!) : inner(n), null);
  for (const n of list('patches')) { const p = isObj(n.v) ? n.v : {}; apply(docsOf(p.patch, p.path?.v), target(p.target)); }
  const ns = kv.namespace?.v;
  if (typeof ns === 'string') for (const r of acc) { r.namespace = ns; }
  const prefix = String(kv.namePrefix?.v ?? ''), suffix = String(kv.nameSuffix?.v ?? '');
  if (prefix || suffix) for (const r of acc) rename(r, prefix + r.names[0] + suffix);
  for (const n of list('patchesJson6902')) { const p = isObj(n.v) ? n.v : {}; apply(docsOf(p.patch, p.path?.v), target(p.target)); }
  return acc;
}
/** A label selector of k=v, k!=v and k terms, against the release's labels. */
function labelled(r: Res, selector: unknown): boolean {
  if (!selector) return true;
  const labels = plain((r.body.v as any).metadata?.v?.labels) ?? {};
  return String(selector).split(',').map(s => s.trim()).every(s => {
    const [, k, op, v] = /^([^=!]+?)\s*(==|=|!=)?\s*([^=]*)$/.exec(s) ?? [];
    return op === '!=' ? labels[k] !== v : op ? labels[k] === v : k in labels;
  });
}

/** The leaves of `n` whose value is the one at the same path of `final`: a replay that disagrees with kustomize cites nothing. */
function leaves(n: N | undefined, final: unknown, at: string[] = [], out: Leaf[] = []): Leaf[] {
  if (!n || final === undefined) return out;
  if (Array.isArray(n.v)) { if (Array.isArray(final)) n.v.forEach((x: N, i: number) => leaves(x, final[i], [...at, String(i)], out)); }
  else if (isObj(n.v)) { if (final && typeof final === 'object') for (const [k, x] of Object.entries(n.v)) leaves(x, (final as any)[k], [...at, k], out); }
  else if (n.v !== null && String(n.v) === String(final)) out.push({ path: at, value: n.v, at: n.at });
  return out;
}

/** Where each value a release gives its chart was set, and the values to render with. `kpath` is the folder the
 *  Flux Kustomization builds; `hr` the release kustomize built; `configMap` finds a ConfigMap of its valuesFrom. */
export function releaseValues(repo: Repo, kpath: string, hr: any, chartRel: string,
  configMap: (name: string) => { data: Record<string, unknown>; file: string | null } | null) {
  const layers: N[] = [];
  const render: { defaults: any | null; values: any[] } = { defaults: null, values: [] };
  const missing: string[] = [];
  // the chart's values.yaml, or the valuesFiles that replace it
  const files = (hr.spec?.chart?.spec?.valuesFiles ?? []).map((f: string) => join(String(f)));
  for (const f of files.length ? files : [join(chartRel, 'values.yaml')]) {
    if (!repo.has(f)) { if (files.length) missing.push(`the values file ${f} does not exist`); continue; }
    const [d] = locate(f, repo.read(f));
    if (d) layers.push(d);
  }
  const base = plain(layers.reduce<N | undefined>((a, n) => merge(a, n), undefined)) ?? {};
  if (files.length) render.defaults = base;
  // valuesFrom: a ConfigMap this repository renders; a Secret is never read
  for (const ref of hr.spec?.valuesFrom ?? []) {
    const cm = ref.kind === 'ConfigMap' ? configMap(ref.name) : null;
    const key = ref.valuesKey ?? 'values.yaml';
    if (!cm || cm.data[key] == null) { if (!ref.optional) missing.push(`valuesFrom ${ref.kind}/${ref.name} is read in the cluster, not here`); continue; }
    const maps = cm.file ? locate(cm.file, repo.read(cm.file)).filter(d => (d.v as any)?.kind?.v === 'ConfigMap' && (d.v as any).data?.v?.[key]) : [];
    const doc = maps.find(d => (d.v as any).metadata?.v?.name?.v === ref.name) ?? maps[0];
    const node: N | undefined = (doc?.v as any)?.data.v[key];
    const nest = <T,>(leaf: T, wrap: (v: Record<string, T>) => T) => String(ref.targetPath).split('.').reduceRight((v, k) => wrap({ [k]: v }), leaf);
    render.values.push(ref.targetPath ? nest<any>(String(cm.data[key]), v => v) : YAML.parse(String(cm.data[key])) ?? {});
    // where the ConfigMap is not a document of the repository (a generator made it), its values cite nothing
    if (node) layers.push(ref.targetPath ? nest<N>(node, v => ({ at: node.at, v })) : inner(node)[0] ?? { at: node.at, v: {} });
  }
  // spec.values as kustomize built them, each value from the file or patch that set it
  const built = build(repo, kpath).filter(r => r.names[0] === hr.metadata?.name);
  const own = built.find(r => r.namespace === hr.metadata?.namespace) ?? built[0];
  const spec: N | undefined = (own?.body.v as any)?.spec?.v?.values;
  render.values.push(hr.spec?.values ?? {});
  const trace = [...layers, ...(spec ? [spec] : [])].reduce<N | undefined>((a, n) => merge(a, n), undefined);
  const given = render.values.reduce((a, v) => coalesce(a, v, true), {});
  return { leaves: leaves(trace, [base, ...render.values].reduce((a, v) => coalesce(a, v))).filter(l => l.at.file), defaults: render.defaults, values: given, missing };
}
/** Helm's merge of values: maps merge, anything else replaces, null removes. With `keep`, a null stays, to remove a value later. */
function coalesce(a: any, b: any, keep = false): any {
  if (!a || typeof a !== 'object' || Array.isArray(a) || !b || typeof b !== 'object' || Array.isArray(b)) return b;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) { if (v === null && !keep) delete out[k]; else out[k] = coalesce(out[k], v, keep); }
  return out;
}

/** The line of the value a row is about: the first form found among the release's values. A leaf whose path fits
 *  `hint` wins; any other must be a name-like string, so a number or a flag never matches by chance. */
export function cite(values: Leaf[], tries: [unknown[], ((path: string[]) => boolean)?][]): At | null {
  for (const [forms, hint] of tries) for (const f of forms) {
    if (f == null || f === '') continue;
    const s = String(f);
    const hits = values.filter(l => String(l.value) === s);
    const fit = hint ? hits.find(l => hint(l.path)) : undefined;
    if (fit) return fit.at;
    if (hits.length && /[a-z]/i.test(s) && s.length >= 3 && !/^(true|false|null)$/i.test(s)) return hits[0].at;
  }
  return null;
}
