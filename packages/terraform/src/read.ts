// Terraform as tables, read statically from the .tf and .tfvars files of one root module: nothing is
// initialised, planned or applied. A module call resolves into the folder `terraform init` downloaded it to
// (.terraform/modules/modules.json) or its local path; a downloaded module's rows say so. Each *.tfvars file is
// an environment; an attribute, a count or an input is evaluated in each one where literals and declared
// values decide it, and is null (unknown) where the cloud does: an id, a computed attribute, a file read.
// A value that looks like a secret by its name is never read.
import type { Column, Files, Gap, Row, Type } from '@openview/engine';
import { resolve as join } from '@openview/engine/paths';
import { parseHcl, evaluate, refsOf, isLiteral, show, walk, UNKNOWN, type Block, type Attr, type Value, type Scope } from './hcl.ts';

export const TF_TABLES = {
  resources: 'env, address (an instance of a count or for_each has its key: x["a"] or x[0]), block (the address without the key), key, module, mode (managed | data), type, name, origin (own | downloaded), instances (null: count or for_each not known statically), count_expr, provider, subscription, file, line',
  attributes: 'env, address (of the instance), attr (dotted, nested blocks included), expr, value (null when not known statically or secret), known, secret, file, line',
  references: 'from, attr, to, to_kind (variable | local | module | resource | data), file, line — what each resource, module call, output and local names',
  links: 'from, to, to_kind (resource | data | variable), attr, file, line — resource to resource, through variables, locals and module outputs; a root variable stands for a value the tfvars give',
  modules: 'env, address, name, parent, source, ref, kind (local | git | registry), dir, origin (own | downloaded | missing), instances, file, line',
  inputs: 'env, module, name, expr, value, known, file, line — the arguments of each module call',
  variables: 'module, name, type, default, description, file, line',
  values: 'env, name, value, file, line — each variable a .tfvars file sets (secret names are not read)',
  outputs: 'module, name, expr, file, line',
  providers: 'env, module, address, name, alias, subscription, source, version, file, line',
  settings: 'block (terraform | cloud | backend), key, value, file, line — the version, the backend or Terraform Cloud workspace',
  locals: 'env, module, name, expr, value, known, file, line',
  ids: 'env, id, kind (subscription | resource_group | resource), subscription, resource_group, type (e.g. virtualNetworks/subnets), name, parent, seen_in, attr, file, line — each Azure resource id a known value holds, and each level above it (subscription, group, parent resource)',
} as const;
export type TfTable = keyof typeof TF_TABLES;

const SECRET = /(password|passwd|secret|token|private_key|access_key|connection_string|sas_token|client_secret)/i;
const META = new Set(['count', 'for_each', 'provider', 'providers', 'depends_on', 'lifecycle', 'provisioner', 'connection', 'source', 'version']);
const ROOTS = new Set(['var', 'local', 'module', 'data', 'each', 'count', 'self', 'path', 'terraform']);

type F = { file: string; block: Block };
type Mod = { key: string; address: string; name: string; dir: string | null; origin: 'own' | 'downloaded' | 'missing'; call: F | null; parent: Mod | null; blocks: F[]; children: Map<string, Mod> };

/** Every table of the root module in `dir`, and what could not be read. */
export async function readTerraform(files: Files, dir: string): Promise<{ tables: Record<TfTable, { columns: Column[]; rows: Row[] }>; gaps: Gap[] }> {
  const mj = join(dir, '.terraform/modules/modules.json');
  const downloaded = new Map<string, string>();
  const fetched = new Map<string, { source: string; version: string | null }>();   // what terraform init downloaded for each call
  const init = await files.read(mj);
  if (init != null) for (const m of JSON.parse(init).Modules ?? []) if (m.Key) { downloaded.set(m.Key, join(dir, m.Dir)); fetched.set(m.Key, { source: String(m.Source ?? ''), version: m.Version ?? null }); }
  const problems: { message: string; file: string; line: number | null }[] = [];
  const inside = async (d: string, ending: string) => ((await files.list(d)) ?? []).filter(f => f.endsWith(ending) && !f.slice(d.length + 1).includes('/')).sort();
  const hcl = async (file: string) => { const ps: { line: number; message: string }[] = []; const block = parseHcl((await files.read(file)) ?? '', ps); for (const p of ps) problems.push({ message: p.message, file: file, line: p.line }); return block; };
  const parse = async (d: string): Promise<F[]> => Promise.all((await inside(d, '.tf')).map(async file => ({ file, block: await hcl(file) })));
  const mods: Mod[] = [];
  const load = async (m: Mod, depth = 0) => {
    mods.push(m);
    m.blocks = m.dir ? await parse(m.dir) : [];
    if (depth > 8) return;
    for (const f of m.blocks) for (const b of f.block.blocks.filter(b => b.type === 'module')) {
      const name = b.labels[0];
      const key = m.key ? `${m.key}.${name}` : name;
      const src = String(evaluate(attr(b, 'source')?.ast ?? { t: 'lit', v: '' }, NO_SCOPE) ?? '');
      const d = downloaded.get(key) ?? (/^\.\.?\//.test(src) && m.dir ? join(m.dir, src) : null);
      const at = d && (await files.list(d))?.length ? d : null;
      const origin = !at ? 'missing' : at.split('/').includes('.terraform') ? 'downloaded' : m.origin === 'downloaded' ? 'downloaded' : 'own';
      const callAt = { file: f.file, line: b.line };
      if (!at) problems.push({ ...callAt, message: /^\.\.?\//.test(src) ? `module ${name}: the folder ${src} does not exist` : `module ${name} (${src}) is not on this machine: run terraform init; the resources it makes are not read` });
      else if (fetched.has(key) && m.origin === 'own' && !/^\.\.?\//.test(src)) {
        // the call names one version, the downloaded copy is another: init was not run again after a bump
        const got = fetched.get(key)!, want = String(evaluate(attr(b, 'version')?.ast ?? { t: 'lit', v: null }, NO_SCOPE) ?? '');
        const ref = (x: string) => /[?&]ref=([^&]+)/.exec(x)?.[1] ?? null, sub = (x: string) => (/\/\/([^?]+)/.exec(x.replace(/^[a-z]+::/, '').replace(/^[a-z]+:\/\//, ''))?.[1] ?? '').replace(/\/+/g, '/');
        if (ref(src) !== ref(got.source) || sub(src) !== sub(got.source)) problems.push({ ...callAt, message: `module ${name} names ${src}, and the downloaded copy is ${got.source}: run terraform init; what is read is the old copy` });
        else if (want && got.version && /^\d/.test(want) && want !== got.version) problems.push({ ...callAt, message: `module ${name} names version ${want}, and the downloaded copy is ${got.version}: run terraform init; what is read is the old copy` });
      }
      const child: Mod = { key, name, address: `${m.address ? m.address + '.' : ''}module.${name}`, dir: at, origin, call: { file: f.file, block: b }, parent: m, blocks: [], children: new Map() };
      m.children.set(name, child);
      await load(child, depth + 1);
    }
  };
  const root: Mod = { key: '', name: '', address: '', dir, origin: 'own', call: null, parent: null, blocks: [], children: new Map() };
  await load(root);

  // environments: each *.tfvars file; terraform.tfvars and *.auto.tfvars apply to all of them
  const tfvars = (await inside(dir, '.tfvars')).map(f => f.slice(dir.length + 1));
  const shared = tfvars.filter(f => f === 'terraform.tfvars' || f.endsWith('.auto.tfvars'));
  const named = tfvars.filter(f => !shared.includes(f));
  const envs = named.length ? named.map(f => f.replace(/\.tfvars$/, '')) : ['default'];
  const given = new Map<string, Map<string, { value: Value; file: string; line: number }>>();
  for (const env of envs) {
    const m = new Map<string, { value: Value; file: string; line: number }>();
    for (const f of [...shared, ...(env === 'default' ? [] : [env + '.tfvars'])]) {
      const abs = join(dir, f);
      for (const a of (await hcl(abs)).attrs) m.set(a.name, { value: evaluate(a.ast, NO_SCOPE), file: abs, line: a.line });
    }
    given.set(env, m);
  }

  const blocksOf = (m: Mod, type: string) => m.blocks.flatMap(f => f.block.blocks.filter(b => b.type === type).map(block => ({ file: f.file, block })));
  const find = (m: Mod, type: string, ...labels: string[]) => blocksOf(m, type).find(x => labels.every((l, i) => x.block.labels[i] === l)) ?? null;
  const localAttr = (m: Mod, name: string) => { for (const x of blocksOf(m, 'locals')) { const a = attr(x.block, name); if (a) return { file: x.file, a }; } return null; };

  // a scope per module and environment: variables from the call (or the tfvars), locals, module outputs, and
  // the literal attributes of a resource; anything else is unknown
  const scopes = new Map<string, Scope>();
  const scopeOf = (m: Mod, env: string): Scope => {
    const k = m.address + '|' + env;
    if (scopes.has(k)) return scopes.get(k)!;
    const memo = new Map<string, Value>();
    const busy = new Set<string>();
    const once = (key: string, f: () => Value) => {
      if (memo.has(key)) return memo.get(key);
      if (busy.has(key)) return UNKNOWN;
      busy.add(key); const v = f(); busy.delete(key); memo.set(key, v); return v;
    };
    const s: Scope = {
      ref: (r, p) => {
        if (r === 'var') return walk(once('var.' + p[0], () => varValue(m, env, String(p[0]))), p.slice(1));
        if (r === 'local') return walk(once('local.' + p[0], () => { const l = localAttr(m, String(p[0])); return l ? evaluate(l.a.ast, s) : UNKNOWN; }), p.slice(1));
        if (r === 'module') {
          const c = m.children.get(String(p[0]));
          if (!c || typeof p[1] !== 'string') return UNKNOWN;
          const rest = p.slice(1).filter((x, i) => !(i === 0 && typeof x === 'number'));
          return walk(once('module.' + p[0] + '.' + rest[0], () => { const o = find(c, 'output', String(rest[0])); const a = o && attr(o.block, 'value'); return a ? evaluate(a.ast, scopeOf(c, env)) : UNKNOWN; }), rest.slice(1));
        }
        if (ROOTS.has(r) && r !== 'data') return UNKNOWN;
        const [type, name, ...rest] = r === 'data' ? p : [r, ...p];
        const res = find(m, r === 'data' ? 'data' : 'resource', String(type), String(name));
        const tail = rest.filter((x, i) => !(i === 0 && typeof x === 'number'));   // the instance index
        const at = res && typeof tail[0] === 'string' ? attr(res.block, String(tail[0])) : null;
        return at ? walk(evaluate(at.ast, s), tail.slice(1)) : UNKNOWN;
      },
    };
    scopes.set(k, s);
    return s;
  };
  const varValue = (m: Mod, env: string, name: string): Value => {
    const decl = find(m, 'variable', name);
    const def = decl && attr(decl.block, 'default');
    if (!m.parent) { const g = given.get(env)!.get(name); if (g) return g.value; }
    else { const a = attr(m.call!.block, name); if (a) return evaluate(a.ast, scopeOf(m.parent, env)); }
    return def ? evaluate(def.ast, NO_SCOPE) : UNKNOWN;
  };
  // the instances of a block: one with no key, or a key each for count and for_each; null when not known statically
  const instancesOf = (b: Block, s: Scope): { key: string | number | null; each?: { key: Value; value: Value }; index?: number }[] | null => {
    const c = attr(b, 'count'), e = attr(b, 'for_each');
    if (c) { const v = evaluate(c.ast, s); const n = typeof v === 'number' ? v : typeof v === 'boolean' ? Number(v) : null; return n == null ? null : Array.from({ length: n }, (_, i) => ({ key: i, index: i })); }
    if (e) {
      const v = evaluate(e.ast, s);
      if (Array.isArray(v)) return v.map(x => ({ key: String(x), each: { key: x, value: x } }));
      if (v !== UNKNOWN && v && typeof v === 'object') return Object.entries(v).map(([k, x]) => ({ key: k, each: { key: k, value: x } }));
      return null;
    }
    return [{ key: null }];
  };
  const within = (s: Scope, i: { each?: { key: Value; value: Value }; index?: number }): Scope => ({
    ref: (r, p) => (r === 'each' && i.each ? (p[0] === 'key' ? i.each.key : p[0] === 'value' ? walk(i.each.value, p.slice(1)) : UNKNOWN) : r === 'count' && i.index != null && p[0] === 'index' ? i.index : s.ref(r, p)),
  });
  const countOf = (b: Block, s: Scope): number | null => {
    const c = attr(b, 'count'), e = attr(b, 'for_each');
    if (c) { const v = evaluate(c.ast, s); return typeof v === 'number' ? v : typeof v === 'boolean' ? Number(v) : null; }
    if (e) { const v = evaluate(e.ast, s); return v === UNKNOWN ? null : Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : null; }
    return 1;
  };
  const multiplier = (m: Mod, env: string): number | null => {
    if (!m.parent) return 1;
    const up = multiplier(m.parent, env);
    const own = countOf(m.call!.block, scopeOf(m.parent, env));
    return up == null || own == null ? (up === 0 || own === 0 ? 0 : null) : up * own;
  };
  // the root provider a resource runs with: its provider argument, through each module call's providers map
  const providerOf = (m: Mod, b: Block): string => {
    const p = attr(b, 'provider');
    let addr = p ? p.expr.trim() : b.labels[0].split('_')[0];
    for (let x = m; x.parent; x = x.parent) {
      const map = attr(x.call!.block, 'providers');
      const hit = map?.ast.t === 'obj' ? map.ast.entries.find(([k]) => (k.t === 'lit' ? String(k.v) : k.t === 'ref' ? [k.root, ...k.path].join('.') : '') === addr) : null;
      if (hit && hit[1].t === 'ref') addr = [hit[1].root, ...hit[1].path].join('.');
    }
    return addr;
  };
  const subscriptionOf = (addr: string, env: string): string | null => {
    const [name, alias] = addr.split('.');
    const p = blocksOf(root, 'provider').find(x => x.block.labels[0] === name && (show(evaluate(attr(x.block, 'alias')?.ast ?? { t: 'lit', v: null }, NO_SCOPE)) ?? undefined) === alias);
    const a = p && attr(p.block, 'subscription_id');
    return a ? show(evaluate(a.ast, scopeOf(root, env))) : null;
  };

  const rows: Record<TfTable, any[]> = { resources: [], attributes: [], references: [], links: [], modules: [], inputs: [], variables: [], values: [], outputs: [], providers: [], settings: [], locals: [], ids: [] };
  const qualify = (m: Mod, r: { root: string; path: (string | number)[] }): { to: string; kind: string; attr?: string } | null => {
    const pre = m.address ? m.address + '.' : '';
    const str = r.path.filter(x => typeof x === 'string') as string[];
    if (r.root === 'var') return { to: `${pre}var.${str[0]}`, kind: 'variable' };
    if (r.root === 'local') return { to: `${pre}local.${str[0]}`, kind: 'local' };
    if (r.root === 'module') return { to: `${pre}module.${str[0]}`, kind: 'module', attr: str[1] };
    if (r.root === 'data') return str.length >= 2 ? { to: `${pre}data.${str[0]}.${str[1]}`, kind: 'data', attr: str[2] } : null;
    if (ROOTS.has(r.root) || !str.length || !r.root.includes('_')) return null;
    return { to: `${pre}${r.root}.${str[0]}`, kind: 'resource', attr: str[1] };
  };
  const flat = (b: Block, prefix = ''): { name: string; a: Attr }[] => [
    ...b.attrs.filter(a => !(prefix === '' && META.has(a.name))).map(a => ({ name: prefix + a.name, a })),
    ...b.blocks.filter(c => !META.has(c.type)).flatMap(c => flat(c.type === 'dynamic' ? (c.blocks.find(x => x.type === 'content') ?? c) : c, `${prefix}${c.type === 'dynamic' ? c.labels[0] : c.type}.`)),
  ];
  const secretAttr = (type: string, name: string) => SECRET.test(name) || ((/_secret$/.test(type) || type === 'random_password') && /(^|\.)(value|result)$/.test(name));
  const exprText = (a: Attr, secret: boolean) => (secret && isLiteral(a.ast) ? '(literal secret, not read)' : a.expr);

  // resource-to-resource links, through variables, locals and module outputs
  const resolved = new Map<string, { to: string; kind: string }[]>();
  const resolve = (m: Mod, r: { root: string; path: (string | number)[] }, depth = 0): { to: string; kind: string }[] => {
    const q = qualify(m, r);
    if (!q || depth > 12) return [];
    const key = q.to + '|' + (q.attr ?? '');
    if (resolved.has(key)) return resolved.get(key)!;
    resolved.set(key, []);
    let out: { to: string; kind: string }[] = [];
    if (q.kind === 'resource' || q.kind === 'data') out = [{ to: q.to, kind: q.kind }];
    else if (q.kind === 'variable') {
      if (!m.parent) out = [{ to: q.to, kind: 'variable' }];
      else { const a = attr(m.call!.block, String(r.path[0])); if (a) out = refsOf(a.ast).flatMap(x => resolve(m.parent!, x, depth + 1)); }
    } else if (q.kind === 'local') { const l = localAttr(m, String(r.path[0])); if (l) out = refsOf(l.a.ast).flatMap(x => resolve(m, x, depth + 1)); }
    else if (q.kind === 'module') {
      const c = m.children.get(String(r.path[0]));
      const o = c && q.attr && find(c, 'output', q.attr);
      const a = o && attr(o.block, 'value');
      if (c && a) out = refsOf(a.ast).flatMap(x => resolve(c, x, depth + 1));
    }
    out = [...new Map(out.map(o => [o.to, o])).values()];
    resolved.set(key, out);
    return out;
  };

  for (const m of mods) {
    const pre = m.address ? m.address + '.' : '';
    for (const kind of ['resource', 'data'] as const) for (const x of blocksOf(m, kind)) {
      const [type, name] = x.block.labels;
      const address = `${pre}${kind === 'data' ? 'data.' : ''}${type}.${name}`;
      const provider = providerOf(m, x.block);
      const cexpr = attr(x.block, 'count')?.expr ?? attr(x.block, 'for_each')?.expr ?? null;
      for (const env of envs) {
        const s = scopeOf(m, env);
        const up = multiplier(m, env);
        const keys = instancesOf(x.block, s);
        // a count or for_each known statically gives a row per instance, with its key; else one row for the block
        const each = keys?.length ? keys : [{ key: null }];
        for (const k of each) {
          const at = k.key == null ? address : `${address}[${typeof k.key === 'number' ? k.key : JSON.stringify(k.key)}]`;
          const instances = keys == null ? (up === 0 ? 0 : null) : keys.length === 0 || up === 0 ? 0 : up == null ? null : up;
          const si = within(s, k);
          rows.resources.push({ env, address: at, block: address, key: k.key == null ? null : String(k.key), module: m.address, mode: kind === 'data' ? 'data' : 'managed', type, name, origin: m.origin, instances, count_expr: cexpr, provider, subscription: subscriptionOf(provider, env), file: x.file, line: x.block.line });
          for (const { name: an, a } of flat(x.block)) {
            const secret = secretAttr(type, an);
            const v = secret ? UNKNOWN : evaluate(a.ast, si);
            rows.attributes.push({ env, address: at, attr: an, expr: exprText(a, secret), value: show(v), known: v !== UNKNOWN, secret, file: x.file, line: a.line });
          }
        }
      }
      for (const { name: an, a } of [...flat(x.block), ...['count', 'for_each', 'depends_on'].map(k => attr(x.block, k)).filter((a): a is Attr => !!a).map(a => ({ name: a.name, a }))]) {
        for (const r of refsOf(a.ast)) {
          const q = qualify(m, r);
          if (q) rows.references.push({ from: address, attr: an, to: q.to, to_kind: q.kind, file: x.file, line: a.line });
          for (const t of resolve(m, r)) if (t.to !== address) rows.links.push({ from: address, to: t.to, to_kind: t.kind, attr: an, file: x.file, line: a.line });
        }
      }
    }
    if (m.call) {
      const b = m.call.block;
      const src = show(evaluate(attr(b, 'source')!.ast, NO_SCOPE)) ?? '';
      const ref = /[?&]ref=([^&]+)/.exec(src)?.[1] ?? show(evaluate(attr(b, 'version')?.ast ?? { t: 'lit', v: null }, NO_SCOPE));
      const kind = /^\.\.?\//.test(src) ? 'local' : /^(git::|git@|github\.com|https?:)/.test(src) ? 'git' : 'registry';
      for (const env of envs) {
        rows.modules.push({ env, address: m.address, name: m.name, parent: m.parent!.address, source: src, ref, kind, dir: m.dir ? m.dir : null, origin: m.origin, instances: multiplier(m, env), file: m.call.file, line: b.line });
        const s = scopeOf(m.parent!, env);
        for (const a of b.attrs.filter(a => !META.has(a.name))) {
          const secret = SECRET.test(a.name);
          const v = secret ? UNKNOWN : evaluate(a.ast, s);
          rows.inputs.push({ env, module: m.address, name: a.name, expr: exprText(a, secret), value: show(v), known: v !== UNKNOWN, file: m.call.file, line: a.line });
        }
      }
      for (const a of b.attrs) for (const r of refsOf(a.ast)) { const q = qualify(m.parent!, r); if (q) rows.references.push({ from: m.address, attr: a.name, to: q.to, to_kind: q.kind, file: m.call.file, line: a.line }); }
    }
    for (const x of blocksOf(m, 'variable')) {
      const g = (k: string) => attr(x.block, k);
      rows.variables.push({ module: m.address, name: x.block.labels[0], type: g('type')?.expr ?? null, default: g('default') ? (SECRET.test(x.block.labels[0]) ? '(not read)' : g('default')!.expr) : null, description: show(evaluate(g('description')?.ast ?? { t: 'lit', v: null }, NO_SCOPE)), file: x.file, line: x.block.line });
    }
    for (const x of blocksOf(m, 'output')) {
      const a = attr(x.block, 'value');
      rows.outputs.push({ module: m.address, name: x.block.labels[0], expr: a?.expr ?? null, file: x.file, line: x.block.line });
      if (a) for (const r of refsOf(a.ast)) { const q = qualify(m, r); if (q) rows.references.push({ from: `${pre}output.${x.block.labels[0]}`, attr: 'value', to: q.to, to_kind: q.kind, file: x.file, line: a.line }); }
    }
    for (const x of blocksOf(m, 'locals')) for (const a of x.block.attrs) {
      for (const env of envs) { const v = evaluate(a.ast, scopeOf(m, env)); rows.locals.push({ env, module: m.address, name: a.name, expr: a.expr, value: show(v), known: v !== UNKNOWN, file: x.file, line: a.line }); }
      for (const r of refsOf(a.ast)) { const q = qualify(m, r); if (q) rows.references.push({ from: `${pre}local.${a.name}`, attr: a.name, to: q.to, to_kind: q.kind, file: x.file, line: a.line }); }
    }
    const required = new Map<string, { source: string | null; version: string | null }>();
    for (const t of blocksOf(m, 'terraform')) for (const rp of t.block.blocks.filter(b => b.type === 'required_providers')) for (const a of rp.attrs) {
      const v = evaluate(a.ast, NO_SCOPE) as any;
      required.set(a.name, { source: v?.source ?? null, version: v?.version ?? null });
    }
    for (const x of blocksOf(m, 'provider')) {
      const alias = show(evaluate(attr(x.block, 'alias')?.ast ?? { t: 'lit', v: null }, NO_SCOPE));
      const name = x.block.labels[0];
      const sub = attr(x.block, 'subscription_id');
      for (const env of envs) rows.providers.push({ env, module: m.address, address: alias ? `${name}.${alias}` : name, name, alias, subscription: sub ? show(evaluate(sub.ast, scopeOf(m, env))) : null, source: required.get(name)?.source ?? null, version: required.get(name)?.version ?? null, file: x.file, line: x.block.line });
    }
    if (!m.parent) for (const t of blocksOf(m, 'terraform')) {
      const put = (block: string, key: string, a: Attr) => rows.settings.push({ block, key, value: show(evaluate(a.ast, NO_SCOPE)) ?? a.expr, file: t.file, line: a.line });
      for (const a of t.block.attrs) put('terraform', a.name, a);
      for (const c of t.block.blocks.filter(b => b.type === 'cloud' || b.type === 'backend')) {
        if (c.type === 'backend') rows.settings.push({ block: 'backend', key: 'type', value: c.labels[0], file: t.file, line: c.line });
        for (const { name, a } of flat(c)) put(c.type, name, a);
      }
    }
  }
  for (const env of envs) for (const [name, g] of given.get(env)!) rows.values.push({ env, name, value: SECRET.test(name) ? '(not read)' : show(g.value), file: g.file, line: g.line });
  rows.links = [...new Map(rows.links.map(l => [`${l.from}|${l.to}|${l.attr}`, l])).values()];

  // the Azure resource ids the known values hold, and every level above each one
  const ID = /\/subscriptions\/([0-9a-f-]{36})(?:\/resourceGroups\/([^/"\s,\]]+)(?:\/providers\/([^/"\s,\]]+)((?:\/[^/"\s,\]]+\/[^/"\s,\]]+)+))?)?/gi;
  const seen = new Set<string>();
  const sources: [any[], (r: any) => string, (r: any) => string][] = [
    [rows.values, r => `var.${r.name}`, () => 'value'], [rows.inputs, r => r.module, r => r.name], [rows.attributes, r => r.address, r => r.attr], [rows.locals, r => `${r.module ? r.module + '.' : ''}local.${r.name}`, r => r.name],
  ];
  for (const [table, where, which] of sources) for (const r of table) {
    if (typeof r.value !== 'string' || !r.value.includes('/subscriptions/')) continue;
    for (const m of r.value.matchAll(ID)) {
      const [, sub, rg, ns, rest] = m;
      const parts = rest ? rest.slice(1).split('/') : [];
      const levels: { id: string; kind: string; type: string | null; name: string; parent: string | null }[] = [{ id: `/subscriptions/${sub}`, kind: 'subscription', type: null, name: sub, parent: null }];
      if (rg) levels.push({ id: `/subscriptions/${sub}/resourceGroups/${rg}`, kind: 'resource_group', type: null, name: rg, parent: levels[0].id });
      for (let i = 0; rg && ns && i + 1 < parts.length; i += 2) {
        const type = parts.filter((_: string, k: number) => k % 2 === 0 && k <= i).join('/');
        levels.push({ id: `${levels[1].id}/providers/${ns}/${parts.slice(0, i + 2).join('/')}`, kind: 'resource', type: `${ns}/${type}`, name: parts[i + 1], parent: levels[levels.length - 1].id });
      }
      for (const l of levels) {
        const key = r.env + '|' + l.id.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        rows.ids.push({ env: r.env, id: l.id, kind: l.kind, subscription: sub, resource_group: l.kind === 'subscription' ? null : rg ?? null, type: l.type, name: l.name, parent: l.parent, seen_in: where(r), attr: which(r), file: r.file, line: r.line });
      }
    }
  }

  if (!root.blocks.length) problems.push({ message: 'this folder has no .tf files: it is not a Terraform root module', file: dir, line: null });
  else if (!rows.resources.length && !rows.modules.length) problems.push({ message: 'no resource and no module call was read here', file: dir, line: null });
  const gaps = [...new Map(problems.map(p => [`${p.file}|${p.line}|${p.message}`, { file: p.file, says: p.line == null ? p.message : `line ${p.line}: ${p.message}` }])).values()];

  const types: Record<string, Type> = { line: 'integer', instances: 'integer', known: 'yes-no', secret: 'yes-no' };
  const tables = Object.fromEntries((Object.keys(TF_TABLES) as TfTable[]).map(t => {
    const names = TF_TABLES[t].split(' — ')[0].split(',').map(c => c.trim().split(' ')[0]);
    return [t, { columns: names.map(name => ({ name, type: types[name] ?? 'text' })), rows: rows[t] }];
  })) as Record<TfTable, { columns: Column[]; rows: Row[] }>;
  return { tables, gaps };
}

const NO_SCOPE: Scope = { ref: () => UNKNOWN };
const attr = (b: Block, name: string) => b.attrs.find(a => a.name === name) ?? null;
