// The reader of Kubernetes, with the Helm and the Kustomize that the page gets, started in Node.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import test, { before } from 'node:test';
import { readKubernetes, type Render } from '../packages/kubernetes/src/read.ts';
import { kubernetes } from '../packages/kubernetes/src/reader.ts';
import { Repo } from '../packages/kubernetes/src/repo.ts';
import { contextWith } from './context.ts';
import { GITOPS } from './gitops.ts';

const VENDOR = path.join(import.meta.dirname, '../packages/kubernetes/vendor');
const call = (name: string, input: string) => { const o = JSON.parse((globalThis as any).render[name](input)); if (o.error) throw new Error(o.error); return o.ok; };
const render: Render = { kustomize: async path => call('kustomize', JSON.stringify({ path })), helm: async chart => call('helm', JSON.stringify(chart)), sum: async t => call('sum', t) };
before(async () => {
  vm.runInThisContext(fs.readFileSync(path.join(VENDOR, 'wasm_exec.js'), 'utf8'));
  const go = new (globalThis as any).Go(), { instance } = await WebAssembly.instantiate(zlib.gunzipSync(fs.readFileSync(path.join(VENDOR, 'render.wasm.gz'))), go.importObject);
  go.run(instance);
});
async function read(change: Record<string, string> = {}, options = { clusters: { prod: 'clusters/prod' } } as { clusters: Record<string, string>; version?: string }) {
  const files = { ...GITOPS, ...change };
  call('load', JSON.stringify({ Text: files }));
  return readKubernetes(new Repo(new Map(Object.entries(files))), '/gitops', options, render);
}

test('a folder is built with its patches, and a chart with the values that its release got', async () => {
  const { workloads, env } = (await read()).tables;
  assert.deepEqual(workloads.rows.map(w => [w.cluster, w.kustomization, w.release, w.name, w.image, w.tag, w.replicas]), [['prod', 'shop', null, 'web', 'registry.example.com/web:1', '1', 2], ['prod', 'shop', 'api', 'api-api', 'registry.example.com/api:7', '7', 3]]);
  // a null in a release removes the value of the chart, as Helm does
  assert.deepEqual(env.rows.filter(e => e.workload === 'api-api').map(e => [e.name, e.value]), [['COLOUR', 'green'], ['HOST', 'none'], ['VERSION', '37']]);
});
test('a row of a chart cites the line that set its value, and its template', async () => {
  const { workloads, env } = (await read()).tables, api = workloads.rows.find(w => w.release === 'api')!, colour = env.rows.find(e => e.name === 'COLOUR')!;
  assert.deepEqual([api.file, api.line, api.template_file], ['/gitops/charts/api/values.yaml', 3, '/gitops/charts/api/templates/all.yaml']);
  assert.deepEqual([colour.file, colour.line], ['/gitops/apps/base/api.yaml', 17]);
});
test('the version of Kubernetes is the one that the view names', async () => {
  const { env } = (await read({}, { clusters: { prod: 'clusters/prod' }, version: '1.33' })).tables;
  assert.equal(env.rows.find(e => e.name === 'VERSION')!.value, '33');
});
test('a secret is not read, in any table', async () => {
  const { tables } = await read();
  assert.doesNotMatch(JSON.stringify(tables), /hunter/);
  assert.deepEqual(tables.secrets.rows.map(s => [s.kind, s.name, s.key]), [['Secret', 'key', 'pin']]);
});
test('what cannot be built is named, and the rest is still read', async () => {
  const says = async (change: Record<string, string>) => (await read(change)).gaps.map(g => `${g.file}: ${g.says}`).join('\n');
  assert.equal(await says({}), '/gitops/apps/base/far.yaml: line 2: prod: the release far (shop) is not built, so nothing in it is read: the chart comes from GitRepository/elsewhere, which is not in this repository');
  assert.match(await says({ 'apps/base/kustomization.yaml': 'resources:\n  - gone.yaml\n' }), /\/gitops\/apps\/prod: prod: shop does not build, so nothing in it is read: .*gone\.yaml/);
  assert.match(await says({ 'charts/api/templates/all.yaml': '{{ .Values.none.more }}' }), /release api \(shop\) is not built.*nil pointer/);
  assert.match(await says({ 'charts/api/Chart.yaml': 'apiVersion: v2\nname: api\nversion: 0.1.0\ndependencies:\n  - name: redis\n    version: 1.0.0\n    repository: https://charts.example.com\n' }), /the chart needs redis from https:\/\/charts\.example\.com, which is not in this repository/);
  assert.match(await says({ 'clusters/test/x.yaml': GITOPS['clusters/prod/shop.yaml'] }), /\/gitops\/clusters\/test: no cluster reaches the Flux Kustomization in this folder/);
});
test('a base from the web is not loaded', async () => {
  for (const from of ['https://example.com/all.yaml', 'https://github.com/example/base?ref=v1', 'github.com/example/base//deep?ref=v1']) {
    assert.match((await read({ 'apps/base/kustomization.yaml': `resources:\n  - ${from}\n` })).gaps.map(g => g.says).join(), /shop does not build/, from);
    assert.equal((await read()).tables.workloads.rows.length, 2);   // and the program still works
  }
});
test('a table, a folder and a cluster that are not there are errors', async () => {
  const files = Object.fromEntries(Object.entries(GITOPS).map(([f, t]) => ['/gitops/' + f, t])), ask = (...a: any[]) => kubernetes.read.kubernetes(contextWith(files), ...a);
  await assert.rejects(ask('../gitops', 'things', { clusters: { prod: 'clusters/prod' } }), /has no table things\. It has: kustomizations/);
  await assert.rejects(ask('../gitops', 'workloads'), /needs the folder that each cluster starts from/);
  await assert.rejects(ask('../none', 'workloads', { clusters: { prod: 'clusters/prod' } }), /There is no folder \/none/);
  await assert.rejects(read({}, { clusters: { prod: 'clusters/nowhere' } }), /There is no folder \/gitops\/clusters\/nowhere, which clusters names for prod/);
  await assert.rejects(ask('../gitops', 'workloads', { clusters: { prod: 'clusters/prod' } }), /there is no program kubernetes here/);
});
