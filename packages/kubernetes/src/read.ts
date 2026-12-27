// A GitOps repository as tables: what each cluster gets, built as Flux builds it. A cluster starts from a folder; each Flux
// Kustomization that it reaches is built with Kustomize, and each HelmRelease whose chart is in the repository with Helm. A
// chart from another place is listed, with why it was not built. The value of a secret is never read: a Secret gives its keys,
// an ExternalSecret what it refers to.
import YAML from 'yaml';
import type { Column, Gap, Row, Type } from '@openview/engine';
import { basename, dirname, join, type Repo } from './repo.ts';
import { TABLES, type KubernetesOptions, type KubernetesTable } from './tables.ts';
import { cite, releaseValues, type Leaf } from './values.ts';

const SECRET = /(password|passwd|secret|token|private_key|access_key|connection_string|sas_token|api_key|client_secret)/i;
const CLUSTER_SCOPED = new Set(['Namespace', 'ClusterRole', 'ClusterRoleBinding', 'CustomResourceDefinition', 'ClusterSecretStore', 'CiliumClusterwideNetworkPolicy', 'StorageClass', 'PriorityClass', 'ClusterIssuer', 'IngressClass', 'GatewayClass', 'MutatingWebhookConfiguration', 'ValidatingWebhookConfiguration', 'PersistentVolume']);

type Obj = { [k: string]: any };
/** `kpath` is the folder its Flux Kustomization builds; a chart's object has its `template` and its release's `values`. */
type Placed = { obj: Obj; cluster: string; kustomization: string; kpath?: string; release: string | null; file: string | null; line: number | null; template?: string | null; values?: Leaf[] };
type Doc = { file: string; kind: string; name: string; line: number; text: string };

const docs = (text: string, errors?: string[]): Obj[] => YAML.parseAllDocuments(text).map(d => {
  if (d.errors.length) { errors?.push(d.errors[0].message.split('\n')[0]); return null; }
  try { return d.toJS(); } catch (e: any) { errors?.push(e.message); return null; }
}).filter(o => o && typeof o === 'object' && o.kind);
const isFlux = (o: Obj, kind: string) => o.kind === kind && String(o.apiVersion ?? '').includes('toolkit.fluxcd.io');

/** What builds the folders and the charts: the worker, or anything that does the same. */
export type Render = {
  kustomize(path: string): Promise<string>;
  /** for each template, by its path in the chart, what it gives */
  helm(chart: { places: Place[]; defaults?: string; values: string; name: string; namespace: string; version: string; apiVersions: string[] }): Promise<Record<string, string>>;
  /** the sha256 of a text */
  sum(text: string): Promise<string>;
};
/** A folder of the repository, and where it goes in a chart: '' or 'charts/<name>/'. */
export type Place = { from: string; to: string };
export type Tables = Record<KubernetesTable, { columns: Column[]; rows: Row[] }>;

/** Every table of the repository in the folder `at`, and what could not be built. */
export async function readKubernetes(repo: Repo, at: string, { clusters, version = '1.37' }: KubernetesOptions, render: Render): Promise<{ tables: Tables; gaps: Gap[] }> {
  const label = (f: string) => join('/', at, f).replace(/^(?!\/)/, '/');
  const files = repo.yaml('.');
  const index = files.flatMap(f => splitDocs(repo, f));
  const entries = Object.entries(clusters).map(([name, folder]) => [join(folder), name] as const);
  for (const [entry, name] of entries) if (!repo.isFolder(entry)) throw new Error(`There is no folder ${label(entry)}, which clusters names for ${name}`);
  const rows = Object.fromEntries(Object.keys(TABLES).map(k => [k, []])) as unknown as Record<KubernetesTable, any[]>;
  const placed: Placed[] = [];
  const read = new Map<string, Set<string>>();   // the files each cluster's Kustomizations read
  const gaps = new Map<string, Gap>();
  /** `file` is a path in the repository */
  const problem = (cluster: string | null, message: string, file: string, line: number | null = null) => { const g = { file: label(file), says: `${line == null ? '' : `line ${line}: `}${cluster ? `${cluster}: ` : ''}${message}` }; gaps.set(g.file + g.says, g); };
  const apiVersions = new Set<string>();
  for (const d of index) { const v = /^apiVersion:\s*(\S+)/m.exec(d.text)?.[1]; if (v) apiVersions.add(v); }
  for (const d of index.filter(d => d.kind === 'CustomResourceDefinition')) {
    const o = YAML.parse(d.text) ?? {};
    for (const v of o.spec?.versions ?? []) apiVersions.add(`${o.spec.group}/${v.name}`);
  }

  for (const [entry, cluster] of entries) {
    const before = placed.length;
    const seen = new Set<string>();
    let self: string | null = null;   // the GitRepository this repository is to Flux
    const queue: { path: string; name: string; target: string | null }[] = [{ path: entry, name: '(entry)', target: null }];
    while (queue.length) {
      const k = queue.shift()!;
      if (seen.has(k.path)) continue;
      seen.add(k.path);
      let objs: Obj[];
      try { objs = await kustomize(repo, k.path, render, (f, m) => problem(cluster, `it is not YAML: ${m}`, f)); }
      catch (e: any) {
        const r = rows.kustomizations.find(x => x.cluster === cluster && x.path === k.path);
        if (r) { r.rendered = false; r.problem = e.message; }
        problem(cluster, `${k.name === '(entry)' ? 'the folder of the cluster' : k.name} does not build, so nothing in it is read: ${e.message}`, k.path);
        continue;
      }
      const own = reachable(repo, k.path);
      for (const f of own) (read.get(cluster) ?? read.set(cluster, new Set()).get(cluster)!).add(f);
      for (const o of objs) {
        if (k.target && !CLUSTER_SCOPED.has(o.kind)) (o.metadata ??= {}).namespace = k.target;
        const at = origin(index, o, own);
        placed.push({ obj: o, cluster, kustomization: k.name, kpath: k.path, release: null, file: at?.file ?? null, line: at?.line ?? null });
        if (isFlux(o, 'GitRepository') && !self) self = o.metadata?.name;
        if (isFlux(o, 'Kustomization')) {
          const p = join(String(o.spec?.path ?? '.'));
          const src = o.spec?.sourceRef ?? {};
          const mine = src.kind === 'GitRepository' && (!self || src.name === self);
          rows.kustomizations.push({ cluster, name: o.metadata?.name, namespace: o.metadata?.namespace ?? null, path: p, source: `${src.kind ?? ''}/${src.name ?? ''}`, depends_on: (o.spec?.dependsOn ?? []).map((d: Obj) => d.name), target_namespace: o.spec?.targetNamespace ?? null,
            rendered: mine && p !== entry ? true : p === entry, problem: mine ? null : `its source ${src.kind}/${src.name} is another repository`, file: at ? label(at.file) : null, line: at?.line ?? null });
          if (mine && p !== entry && repo.isFolder(p)) queue.push({ path: p, name: o.metadata?.name, target: o.spec?.targetNamespace ?? null });
          else if (mine && p !== entry) { const r = rows.kustomizations[rows.kustomizations.length - 1]; r.rendered = false; r.problem = `${p} does not exist`; problem(cluster, `${r.name} syncs ${p}, which does not exist`, at?.file ?? k.path, at?.line); }
        }
      }
    }
    // the HelmReleases this cluster reached, rendered from the charts the repository vendors
    for (const pr of placed.filter(x => x.cluster === cluster && isFlux(x.obj, 'HelmRelease'))) {
      const o = pr.obj;
      const ns = o.spec?.targetNamespace ?? o.metadata?.namespace ?? 'default';
      const release = await fluxRelease(o.spec?.releaseName ?? (o.spec?.targetNamespace ? `${o.spec.targetNamespace}-${o.metadata.name}` : o.metadata.name), render);
      const c = o.spec?.chart?.spec ?? {};
      const chart = String(c.chart ?? o.spec?.chartRef?.name ?? '');
      const local = c.sourceRef?.kind === 'GitRepository' && (!self || c.sourceRef?.name === self);
      const row = { cluster, kustomization: pr.kustomization, name: o.metadata?.name, namespace: ns, release, chart, version: c.version ?? null, source: `${c.sourceRef?.kind ?? o.spec?.chartRef?.kind ?? ''}/${c.sourceRef?.name ?? o.spec?.chartRef?.name ?? ''}`, rendered: false, problem: null as string | null, file: pr.file ? label(pr.file) : null, line: pr.line };
      rows.releases.push(row);
      const skip = (why: string) => { row.problem = why; problem(cluster, `the release ${row.name} (${row.namespace}) is not built, so nothing in it is read: ${why}`, pr.file ?? pr.kpath!, pr.line); };
      if (!local) { skip(`the chart comes from ${row.source}, which is not in this repository`); continue; }
      const chartDir = join(chart);
      if (!repo.has(join(chartDir, 'Chart.yaml'))) { skip(`${chart} has no Chart.yaml`); continue; }
      try {
        // where each value the chart is given was set: the release, the patches kustomize applied to it, its values files and ConfigMaps
        const cm = (name: string) => { const x = placed.find(x => x.cluster === cluster && x.obj.kind === 'ConfigMap' && x.obj.metadata?.name === name && x.obj.metadata?.namespace === o.metadata?.namespace); return x ? { data: x.obj.data ?? {}, file: x.file } : null; };
        const values = releaseValues(repo, pr.kpath!, o, chartDir, cm);
        const places = placesOf(repo, chartDir);
        const out = await render.helm({ places, defaults: values.defaults ? JSON.stringify(values.defaults) : undefined, values: JSON.stringify(values.values), name: release, namespace: ns, version, apiVersions: [...apiVersions] });
        row.rendered = true;
        if (values.missing.length) { row.problem = values.missing.join('; '); problem(cluster, `the release ${row.name} is built without all its values: ${row.problem}`, pr.file ?? pr.kpath!, pr.line); }
        for (const [source, text] of Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1))) for (const obj of docs(text)) {
          if (!CLUSTER_SCOPED.has(obj.kind)) (obj.metadata ??= {}).namespace ??= ns;
          const tpl = sourceFile(repo, places, source);
          placed.push({ obj, cluster, kustomization: pr.kustomization, release, file: tpl, line: tpl ? 1 : null, template: tpl, values: values.leaves });
        }
      } catch (e: any) { skip(e.message); }
    }
    if (placed.length === before) problem(cluster, 'the cluster gets nothing from this folder', entry);
  }

  // a Flux Kustomization that no cluster reaches: a cluster that `clusters` does not name, or a file nothing syncs
  {
    const reached = new Set(placed.map(p => p.file).filter(Boolean));
    const lost = new Map<string, number>();
    for (const d of index) if (d.kind === 'Kustomization' && /^apiVersion:\s*["']?kustomize\.toolkit\.fluxcd\.io\//m.test(d.text) && !reached.has(d.file)) lost.set(dirname(d.file), (lost.get(dirname(d.file)) ?? 0) + 1);
    for (const [dir, n] of lost) problem(null, `no cluster reaches ${n === 1 ? 'the Flux Kustomization' : `the ${n} Flux Kustomizations`} in this folder. If a cluster starts here, name it in clusters`, dir);
  }

  for (const p of placed) rowsOf(p, rows, placed, label);
  // every manifest of the repository, and the clusters that read its file; a chart's own files are its templates, not manifests
  const charts = files.filter(f => basename(f) === 'Chart.yaml').map(f => dirname(f) + '/');
  for (const d of index) {
    if (charts.some(c => d.file.startsWith(c)) || /^apiVersion:\s*["']?kustomize\.config\.k8s\.io\//m.test(d.text)) continue;
    const o = (() => { try { return YAML.parse(d.text) ?? {}; } catch { return {}; } })();
    rows.manifests.push({ kind: d.kind, api_version: o.apiVersion ?? null, name: d.name || null, namespace: o.metadata?.namespace ?? null,
      clusters: [...read].filter(([, fs]) => fs.has(d.file)).map(([c]) => c), file: label(d.file), line: d.line });
  }
  const types: Record<string, Type> = { line: 'integer', replicas: 'integer', backend_port: 'integer', port: 'integer', rendered: 'yes-no', tls_granted: 'yes-no' };
  const tables = Object.fromEntries((Object.keys(TABLES) as KubernetesTable[]).map(t => {
    const columns = TABLES[t].split(' — ')[0].replace(/\((?!list)[^)]*\)/g, '').replace(/\(list[^)]*\)/g, '[]').split(',').map((c): Column => { const [name, list] = c.trim().split(' '); return { name, type: types[name] ?? 'text', ...(list ? { list: true } : {}) }; });
    return [t, { columns, rows: rows[t] }];
  })) as Tables;
  return { tables, gaps: [...gaps.values()] };
}

/** The objects a folder builds to: what Kustomize makes of it, or every manifest below a folder with no kustomization.yaml. */
async function kustomize(repo: Repo, rel: string, render: Render, bad: (file: string, message: string) => void): Promise<Obj[]> {
  if (repo.kustomization(rel)) return docs(await render.kustomize(rel));
  return repo.yaml(rel).flatMap(f => { const errors: string[] = []; const out = docs(repo.read(f), errors); if (errors.length) bad(f, errors[0]); return out; });
}

/** The rows one object adds to each table. */
function rowsOf(p: Placed, rows: Record<KubernetesTable, any[]>, all: Placed[], label: (f: string) => string) {
  const o = p.obj, md = o.metadata ?? {}, spec = o.spec ?? {};
  const base = { cluster: p.cluster, kustomization: p.kustomization, namespace: md.namespace ?? null };
  // A chart's row cites the line of its release's values that set the value the row is about; a value the chart
  // computes cites the template. Every row of a chart keeps the template in template_file.
  const file = p.file ? label(p.file) : null, line = p.line;
  const tpl = { template_file: p.template ? label(p.template) : null };
  const src = (...tries: [unknown[], ((path: string[]) => boolean)?][]) => {
    const hit = p.values ? cite(p.values, tries) : null;
    return { file: hit ? label(hit.file) : file, line: hit ? hit.line : line, ...tpl };
  };
  const key = (re: RegExp) => (path: string[]) => path.some(k => re.test(k));
  const own = src();
  rows.objects.push({ cluster: p.cluster, kustomization: p.kustomization, release: p.release, kind: o.kind, api_version: o.apiVersion, name: md.name, namespace: md.namespace ?? null, ...own });
  const host = md.annotations?.['external-dns.alpha.kubernetes.io/hostname'];
  if (host) for (const h of String(host).split(',')) rows.dns.push({ ...base, name: md.name, dns_name: h.trim(), record_type: md.annotations?.['external-dns.alpha.kubernetes.io/record-type'] ?? null, targets: [], ...src([[h.trim()], key(/host|dns/i)]) });
  const containers = containersOf(o);
  if (containers.length) {
    const pod = podSpecOf(o);
    for (const c of containers) {
      const img = String(c.image ?? '');
      const [, registry, repository, tag] = /^(?:([^/]+\.[^/]+|localhost(?::\d+)?)\/)?([^:@]+)(?:[:@](.+))?$/.exec(img) ?? [];
      rows.workloads.push({ ...base, release: p.release, kind: o.kind, name: md.name, container: c.name, image: img, registry: registry ?? 'docker.io', repository: repository ?? img, tag: tag ?? 'latest',
        replicas: typeof spec.replicas === 'number' ? spec.replicas : null, ports: (c.ports ?? []).map((x: Obj) => `${x.containerPort}${x.protocol && x.protocol !== 'TCP' ? '/' + x.protocol : ''}`),
        labels: Object.entries(podLabelsOf(o)).map(([k, v]) => `${k}=${v}`), service_account: pod?.serviceAccountName ?? null,
        ...src([[img, img.split('@')[0].replace(/:[^/:]*$/, ''), repository], key(/image|repository/i)], [[spec.replicas], key(/replica/i)]) });
      // an env row cites its value (set under a key of its name), or the secret key it reads
      const env = (name: string, value: string | null, from_kind: string, from_name: string | null, from_key: string | null) =>
        rows.env.push({ ...base, workload: md.name, container: c.name, name, value: value != null && SECRET.test(name) ? '(not read)' : value, from_kind, from_name, from_key,
          ...(from_kind === 'secret' ? src([[from_key], key(/key/i)], [[from_name]]) : from_kind === 'field' ? own : src([[value], at => at[at.length - 1] === name || at[at.length - 1] === from_key])) });
      for (const e of c.env ?? []) {
        const v = e.valueFrom ?? {};
        if (v.secretKeyRef) env(e.name, null, 'secret', v.secretKeyRef.name, v.secretKeyRef.key);
        else if (v.configMapKeyRef) env(e.name, configValue(all, p, v.configMapKeyRef.name, v.configMapKeyRef.key), 'configmap', v.configMapKeyRef.name, v.configMapKeyRef.key);
        else if (v.fieldRef || v.resourceFieldRef) env(e.name, (v.fieldRef ?? v.resourceFieldRef).fieldPath ?? (v.resourceFieldRef?.resource ?? null), 'field', null, null);
        else env(e.name, e.value == null ? null : String(e.value), 'value', null, null);
      }
      for (const f of c.envFrom ?? []) {
        if (f.configMapRef) {
          const cm = all.find(x => x.cluster === p.cluster && x.obj.kind === 'ConfigMap' && x.obj.metadata?.name === f.configMapRef.name && x.obj.metadata?.namespace === md.namespace);
          const data = cm?.obj.data ?? {};
          if (!cm) env('*', null, 'configmap', f.configMapRef.name, null);
          for (const [k, v] of Object.entries(data)) env((f.prefix ?? '') + k, String(v), 'configmap', f.configMapRef.name, k);
        }
        if (f.secretRef) {
          const keys = secretKeys(all, p, f.secretRef.name);
          if (!keys.length) env('*', null, 'secret', f.secretRef.name, null);
          for (const k of keys) env((f.prefix ?? '') + k, null, 'secret', f.secretRef.name, k);
        }
      }
    }
  }
  switch (o.kind) {
    case 'Service':
      rows.services.push({ ...base, name: md.name, type: spec.type ?? 'ClusterIP', ports: (spec.ports ?? []).map((x: Obj) => `${x.port}${x.targetPort != null && x.targetPort !== x.port ? '→' + x.targetPort : ''}${x.protocol && x.protocol !== 'TCP' ? '/' + x.protocol : ''}`), selector: sel(spec.selector), ...own });
      break;
    case 'HTTPRoute': case 'GRPCRoute': {
      const gw = (spec.parentRefs ?? []).map((r: Obj) => `${r.namespace ?? md.namespace}/${r.name}`).join(', ') || null;
      for (const h of spec.hostnames?.length ? spec.hostnames : [null]) for (const r of spec.rules ?? [{}]) {
        const paths = (r.matches ?? [{}]).map((m: Obj) => m.path?.value ?? '/');
        for (const b of r.backendRefs?.length ? r.backendRefs : [{}])
          for (const pth of paths) rows.routes.push({ ...base, name: md.name, kind: o.kind, hostname: h, path: pth, gateway: gw, backend: b.name ?? null, backend_namespace: b.name ? b.namespace ?? md.namespace : null, backend_port: b.port ?? null, labels: labelsOf(md), ...src([[h], key(/host/i)], [[b.name], key(/service|backend|name/i)]) });
      }
      break;
    }
    case 'Ingress':
      for (const r of spec.rules ?? []) for (const pth of r.http?.paths ?? [])
        rows.routes.push({ ...base, name: md.name, kind: 'Ingress', hostname: r.host ?? null, path: pth.path ?? '/', gateway: spec.ingressClassName ?? md.annotations?.['kubernetes.io/ingress.class'] ?? null, backend: pth.backend?.service?.name ?? null, backend_namespace: md.namespace, backend_port: pth.backend?.service?.port?.number ?? null, labels: labelsOf(md), ...src([[r.host], key(/host/i)], [[pth.backend?.service?.name], key(/service|backend|name/i)]) });
      break;
    case 'Gateway':
      for (const l of spec.listeners?.length ? spec.listeners : [{}]) {
        const refs: Obj[] = l.tls?.certificateRefs ?? [];
        rows.gateways.push({ ...base, name: md.name, class: spec.gatewayClassName ?? null, listener: l.name ?? null, hostname: l.hostname ?? null, port: l.port ?? null, protocol: l.protocol ?? null,
          tls_secret: refs.map(c => `${c.namespace ?? md.namespace}/${c.name}`).join(', ') || null, tls_granted: refs.length ? refs.every(c => granted(all, p, c)) : null, ...src([[l.hostname], key(/host/i)], [refs.map(c => c.name), key(/cert|secret|tls/i)]) });
      }
      break;
    case 'NetworkPolicy': {
      const who = sel(spec.podSelector) || 'every pod';
      for (const [dir, list, key] of [['ingress', spec.ingress, 'from'], ['egress', spec.egress, 'to']] as const) {
        if (!(spec.policyTypes ?? ['Ingress']).map((x: string) => x.toLowerCase()).includes(dir)) continue;
        if (!list?.length) rows.policies.push({ ...base, kind: o.kind, name: md.name, selector: who, direction: dir, peer: 'nothing (denied)', ports: [], ...own });
        for (const r of list ?? []) {
          const ports = (r.ports ?? []).map((x: Obj) => `${x.port ?? '*'}${x.protocol && x.protocol !== 'TCP' ? '/' + x.protocol : ''}`);
          const peers = r[key] ?? [];
          if (!peers.length) rows.policies.push({ ...base, kind: o.kind, name: md.name, selector: who, direction: dir, peer: 'anywhere', ports, ...own });
          for (const x of peers) rows.policies.push({ ...base, kind: o.kind, name: md.name, selector: who, direction: dir, ports, ...own,
            peer: x.ipBlock ? `cidr ${x.ipBlock.cidr}` : [x.namespaceSelector ? `namespaces ${sel(x.namespaceSelector) || 'all'}` : null, x.podSelector ? `pods ${sel(x.podSelector) || 'all'}` : null].filter(Boolean).join(' · ') });
        }
      }
      break;
    }
    case 'CiliumNetworkPolicy': case 'CiliumClusterwideNetworkPolicy':
      for (const s of spec.specs ?? [spec]) {
        const who = sel(s.endpointSelector ?? s.nodeSelector) || 'every pod';
        for (const [dir, list] of [['ingress', s.ingress], ['egress', s.egress], ['ingress', s.ingressDeny], ['egress', s.egressDeny]] as const) for (const r of list ?? []) {
          const ports = (r.toPorts ?? []).flatMap((t: Obj) => (t.ports ?? []).map((x: Obj) => `${x.port}${x.protocol && x.protocol !== 'TCP' && x.protocol !== 'ANY' ? '/' + x.protocol : ''}`));
          const peers: string[] = [
            ...(r.fromEndpoints ?? r.toEndpoints ?? []).map((e: Obj) => `pods ${sel(e) || 'all'}`),
            ...(r.fromEntities ?? r.toEntities ?? []).map((e: string) => `entity ${e}`),
            ...(r.fromCIDR ?? r.toCIDR ?? []).map((c: string) => `cidr ${c}`), ...(r.fromCIDRSet ?? r.toCIDRSet ?? []).map((c: Obj) => `cidr ${c.cidr}`),
            ...(r.toFQDNs ?? []).map((f: Obj) => `fqdn ${f.matchName ?? f.matchPattern}`), ...(r.toServices ?? []).map((x: Obj) => `service ${x.k8sService?.namespace ?? ''}/${x.k8sService?.serviceName ?? sel(x.k8sServiceSelector?.selector)}`),
          ];
          for (const peer of peers.length ? peers : ['anywhere']) rows.policies.push({ ...base, kind: o.kind, name: md.name, selector: who, direction: list === s.ingressDeny || list === s.egressDeny ? `${dir} denied` : dir, peer, ports, ...own });
        }
      }
      break;
    case 'ExternalSecret': {
      const store = spec.secretStoreRef ? `${spec.secretStoreRef.kind ?? 'SecretStore'}/${spec.secretStoreRef.name}` : null;
      const target = spec.target?.name ?? md.name;
      const made = { store, vault: storeVault(all, p, spec.secretStoreRef), target, type: spec.target?.template?.type ?? 'Opaque', refresh: spec.refreshInterval ?? null };
      for (const d of spec.data ?? []) rows.secrets.push({ ...base, kind: o.kind, name: md.name, ...made, key: d.secretKey, remote: d.remoteRef?.key ?? null, ...src([[d.remoteRef?.key], key(/key/i)], [[d.secretKey], key(/key/i)]) });
      for (const d of spec.dataFrom ?? []) rows.secrets.push({ ...base, kind: o.kind, name: md.name, ...made, key: '*', remote: d.extract?.key ?? d.find?.name?.regexp ?? null, ...src([[d.extract?.key ?? d.find?.name?.regexp], key(/key/i)]) });
      break;
    }
    case 'SecretStore': case 'ClusterSecretStore': {
      const az = spec.provider?.azurekv;
      rows.secrets.push({ ...base, kind: o.kind, name: md.name, store: null, vault: az?.vaultUrl ?? Object.keys(spec.provider ?? {})[0] ?? null, target: null, type: null, refresh: null, key: null, remote: az?.authType ?? null, ...src([[az?.vaultUrl], key(/vault|url/i)]) });
      break;
    }
    case 'Secret':
      for (const k of Object.keys({ ...(o.data ?? {}), ...(o.stringData ?? {}) })) rows.secrets.push({ ...base, kind: 'Secret', name: md.name, store: null, vault: null, target: md.name, type: o.type ?? 'Opaque', refresh: null, key: k, remote: null, ...src([[k]]) });
      break;
    case 'Role': case 'ClusterRole':
      rows.rbac.push({ ...base, kind: o.kind, name: md.name, role: null, subject: null, rules: (o.rules ?? []).map((r: Obj) => `${(r.verbs ?? []).join('/')} ${(r.resources ?? r.nonResourceURLs ?? []).join(',')}`).join('; '), ...own });
      break;
    case 'RoleBinding': case 'ClusterRoleBinding':
      for (const s of o.subjects ?? []) rows.rbac.push({ ...base, kind: o.kind, name: md.name, role: `${o.roleRef?.kind}/${o.roleRef?.name}`, subject: `${s.kind}/${s.namespace ? s.namespace + '/' : ''}${s.name}`, rules: null, ...own });
      break;
    case 'ServiceAccount':
      rows.accounts.push({ ...base, name: md.name, client_id: md.annotations?.['azure.workload.identity/client-id'] ?? null, annotations: md.annotations ? JSON.stringify(md.annotations) : null, ...src([[md.annotations?.['azure.workload.identity/client-id']], key(/client|identity/i)]) });
      break;
    case 'DNSEndpoint':
      for (const e of spec.endpoints ?? []) rows.dns.push({ ...base, name: md.name, dns_name: e.dnsName, record_type: e.recordType ?? null, targets: e.targets ?? [], ...src([[e.dnsName], key(/host|dns/i)]) });
      break;
  }
}

/** Flux shortens a release name longer than Helm's 53 characters: its first 40, a dash and 12 of its sha256. */
const fluxRelease = async (n: string, render: Render) => (n.length <= 53 ? n : `${n.slice(0, 40)}-${(await render.sum(n)).slice(0, 12)}`);

// ---- helpers ------------------------------------------------------------------------------------------------
function containersOf(o: Obj): Obj[] { const p = podSpecOf(o); return p ? [...(p.initContainers ?? []), ...(p.containers ?? [])] : []; }
function podLabelsOf(o: Obj): Record<string, string> {
  if (o.kind === 'Pod') return o.metadata?.labels ?? {};
  if (o.kind === 'CronJob') return o.spec?.jobTemplate?.spec?.template?.metadata?.labels ?? {};
  return o.spec?.template?.metadata?.labels ?? {};
}
function podSpecOf(o: Obj): Obj | null {
  if (['Deployment', 'StatefulSet', 'DaemonSet', 'ReplicaSet', 'Job'].includes(o.kind)) return o.spec?.template?.spec ?? null;
  if (o.kind === 'CronJob') return o.spec?.jobTemplate?.spec?.template?.spec ?? null;
  if (o.kind === 'Pod') return o.spec ?? null;
  return null;
}
/** A label selector as text: k=v, k in (a, b), k. */
function sel(s: Obj | undefined | null): string {
  if (!s) return '';
  const ml = Object.entries(s.matchLabels ?? (s.matchExpressions || s.matchLabels ? {} : s)).filter(([, v]) => typeof v !== 'object').map(([k, v]) => `${k.replace(/^k8s:/, '')}=${v}`);
  const me = (s.matchExpressions ?? []).map((e: Obj) => `${e.key} ${e.operator.toLowerCase()}${e.values ? ` (${e.values.join(', ')})` : ''}`);
  return [...ml, ...me].join(', ');
}
const labelsOf = (md: Obj) => Object.entries(md.labels ?? {}).map(([k, v]) => `${k}=${v}`);
/** A Gateway may read a certificate in its own namespace, or in another one whose ReferenceGrant lets Gateways of its namespace read that Secret. */
function granted(all: Placed[], p: Placed, ref: Obj): boolean {
  const gwNs = p.obj.metadata?.namespace, ns = ref.namespace ?? gwNs;
  if (ns === gwNs) return true;
  return all.some(x => x.cluster === p.cluster && x.obj.kind === 'ReferenceGrant' && x.obj.metadata?.namespace === ns
    && (x.obj.spec?.from ?? []).some((f: Obj) => f.kind === 'Gateway' && f.namespace === gwNs && (f.group ?? '') === 'gateway.networking.k8s.io')
    && (x.obj.spec?.to ?? []).some((t: Obj) => t.kind === 'Secret' && (t.group ?? '') === '' && (!t.name || t.name === ref.name)));
}
function configValue(all: Placed[], p: Placed, name: string, key: string): string | null {
  const cm = all.find(x => x.cluster === p.cluster && x.obj.kind === 'ConfigMap' && x.obj.metadata?.name === name && x.obj.metadata?.namespace === p.obj.metadata?.namespace);
  const v = cm?.obj.data?.[key];
  return v == null ? null : String(v);
}
/** The keys of a Secret a workload reads: from an ExternalSecret that makes it, or the Secret itself (keys only). */
function secretKeys(all: Placed[], p: Placed, name: string): string[] {
  const ns = p.obj.metadata?.namespace;
  const es = all.filter(x => x.cluster === p.cluster && x.obj.kind === 'ExternalSecret' && x.obj.metadata?.namespace === ns && (x.obj.spec?.target?.name ?? x.obj.metadata?.name) === name);
  if (es.length) return es.flatMap(x => (x.obj.spec?.data ?? []).map((d: Obj) => d.secretKey));
  const s = all.find(x => x.cluster === p.cluster && x.obj.kind === 'Secret' && x.obj.metadata?.name === name && x.obj.metadata?.namespace === ns);
  return s ? Object.keys({ ...(s.obj.data ?? {}), ...(s.obj.stringData ?? {}) }) : [];
}
function storeVault(all: Placed[], p: Placed, ref: Obj | undefined): string | null {
  if (!ref) return null;
  const kind = ref.kind ?? 'SecretStore';
  const s = all.find(x => x.cluster === p.cluster && x.obj.kind === kind && x.obj.metadata?.name === ref.name && (kind === 'ClusterSecretStore' || x.obj.metadata?.namespace === p.obj.metadata?.namespace));
  return s?.obj.spec?.provider?.azurekv?.vaultUrl ?? null;
}

/** The folders that make a chart: its own, and for each dependency on a folder (file://) that one, in charts/. */
function placesOf(repo: Repo, dir: string, to = '', above: string[] = []): Place[] {
  if (above.includes(dir)) throw new Error(`the chart ${dir} depends on itself`);
  const chart = YAML.parse(repo.read(join(dir, 'Chart.yaml'))) ?? {}, out: Place[] = [{ from: dir, to }], here = repo.under(join(dir, 'charts'));
  for (const d of chart.dependencies ?? []) {
    const url = String(d.repository ?? ''), from = join(dir, url.slice(7));
    if (url.startsWith('file://')) {
      if (!repo.has(join(from, 'Chart.yaml'))) throw new Error(`the chart ${d.name} should be in ${from}, and there is none`);
      out.push(...placesOf(repo, from, `${to}charts/${d.name}/`, [...above, dir]));
    } else if (!here.some(f => f.startsWith(join(dir, 'charts', String(d.name)) + '/') || basename(f).startsWith(`${d.name}-`))) throw new Error(`the chart needs ${d.name} from ${url || 'its folder charts'}, which is not in this repository`);
  }
  return out;
}
/** The file in the repository of a template that Helm names: <chart>/templates/x.yaml, or <chart>/charts/<name>/templates/x.yaml. */
function sourceFile(repo: Repo, places: Place[], source: string): string | null {
  const inChart = source.slice(source.indexOf('/') + 1), p = places.filter(p => inChart.startsWith(p.to)).sort((a, b) => b.to.length - a.to.length)[0];
  const f = join(p.from, inChart.slice(p.to.length));
  return repo.has(f) ? f : null;
}

function splitDocs(repo: Repo, rel: string): Doc[] {
  const text = repo.read(rel);
  if (text.length > 1_000_000 || /\{\{/.test(text.slice(0, 4000)) && rel.includes('/templates/')) return [];   // a chart template is not a manifest
  const out: Doc[] = [];
  let line = 1;
  for (const chunk of text.split(/^---.*$/m)) {
    const kind = /^kind:\s*(\S+)/m.exec(chunk)?.[1];
    const name = /^metadata:\s*\n(?:[ \t]+.*\n)*?[ \t]+name:\s*["']?([^"'\s#]+)/m.exec(chunk)?.[1] ?? '';
    const k = chunk.search(/^kind:/m);
    if (kind) out.push({ file: rel, kind, name, line: line + (k < 0 ? 0 : chunk.slice(0, k).split('\n').length - 1), text: chunk });
    line += chunk.split('\n').length - 1 + 1;
  }
  return out;
}
/** The files a kustomization folder reads: its resources, bases, components and patches, followed through each
 *  folder's kustomization.yaml; a folder with none gives every manifest below it. The folder's own files come first. */
function reachable(repo: Repo, rel: string, seen = new Set<string>()): string[] {
  if (seen.has(rel)) return [];
  seen.add(rel);
  const kf = repo.kustomization(rel);
  if (!kf) return repo.yaml(rel);
  const k = YAML.parse(repo.read(kf)) ?? {};
  const out: string[] = [];
  const add = (p: unknown) => {
    if (typeof p !== 'string' || /^[a-z]+:\/\//.test(p)) return;
    const r = join(rel, p);
    if (r.startsWith('..') || !repo.has(r)) return;
    if (repo.isFolder(r)) out.push(...reachable(repo, r, seen)); else out.push(r);
  };
  for (const key of ['resources', 'bases', 'components', 'patchesStrategicMerge']) for (const p of k[key] ?? []) add(p);
  for (const p of [...(k.patches ?? []), ...(k.patchesJson6902 ?? [])]) add(p?.path);
  const mine = (f: string) => f.startsWith(rel + '/');
  return [...new Set(out)].sort((a, b) => Number(mine(b)) - Number(mine(a)));
}

/** Where an object built by kustomize was written: a document of its kind and name (or the name it was renamed
 *  from) among the files its kustomization reads, its own folder's first. */
function origin(index: Doc[], o: Obj, own: string[]): { file: string; line: number } | null {
  const name = String(o.metadata?.name ?? '');
  const rank = new Map(own.map((f, i) => [f, i]));
  const at = (f: string) => rank.get(f) ?? 1e6;
  const cands = index.filter(d => d.kind === o.kind && (d.name === name || (d.name && name.startsWith(d.name))));
  cands.sort((a, b) => Number(at(a.file) === 1e6) - Number(at(b.file) === 1e6) || Number(b.name === name) - Number(a.name === name) || at(a.file) - at(b.file) || b.name.length - a.name.length);
  const c = cands[0];
  return c ? { file: c.file, line: c.line } : null;
}
