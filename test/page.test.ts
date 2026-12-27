// The example in a real browser: the plain page, the engine, and the files on disk.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { GITOPS } from './gitops.ts';
import { copyExample } from './records.ts';
// @ts-ignore a plain script
import { serve } from '../apps/page/serve.mjs';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let browser: Browser, server: { url: string; close(): void }, folder: string;
const put = (file: string, text: string) => { const f = path.join(folder, file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

before(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'openview-'));
  copyExample(folder);
  fs.writeFileSync(path.join(folder, 'data/tasks/keys.task.md'), 'Call the old landlord about the keys.\n');
  server = await serve(folder);
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});
after(async () => { await browser?.close(); server?.close(); });

async function open(view: string, values = {}): Promise<Page> {
  for (const p of (await browser.pages()).slice(1)) await p.close();   // each page holds a connection to watch the files, and Chrome gives one address only six
  const page = await browser.newPage();
  await page.goto(`${server.url}/?${new URLSearchParams({ view, values: JSON.stringify(values) })}`);
  await page.waitForFunction(() => ['drawn', 'failed'].includes(document.body.dataset.state!), { timeout: 15_000 });
  return page;
}
const frame = async (p: Page) => (await (await p.waitForSelector('iframe'))!.contentFrame())!;
const says = (p: Page) => p.$$eval('.ov-says', x => x.map(e => e.textContent).join('\n'));

test('the board draws, a filter asks again, and a click opens a task', async () => {
  const p = await open('/views/board.view.tsx'), f = await frame(p);
  assert.deepEqual(await f.$$eval('h2', x => x.map(e => e.textContent)), ['to-do 3', 'doing 2', 'done 2']);
  await f.select('select', '/data/people/omar.person.md');
  await f.waitForFunction(() => document.querySelectorAll('[data-slot=card] button').length === 2);
  await f.click('[data-slot=card] button');
  await p.waitForFunction(() => document.title === 'Move the two servers');
  assert.match(await (await frame(p)).$eval('main', e => e.textContent!), /Move the two servers.*to-do.*omar.*2027-01-12/);
  await p.goBack();
  await p.waitForFunction(() => document.title === 'Office move');
});
test('the engine says what could not be read', async () => {
  const p = await open('/views/board.view.tsx');
  assert.match(await says(p), /1 thing in the files could not be read.*keys\.task\.md: it has no heading/);
});
test('a changed file is drawn again', async () => {
  const p = await open('/views/board.view.tsx'), f = await frame(p), file = 'data/tasks/plant-tree.task.md';
  put(file, fs.readFileSync(path.join(folder, file), 'utf8').replace('to-do', 'done'));
  await f.waitForFunction(() => document.querySelectorAll('h2')[2].textContent === 'done 3', { timeout: 5000 });
});
test('a view that needs a value says so', async () => { assert.match(await says(await open('/views/task.view.tsx')), /needs file: the file of a task/); });

const HEAD = `import { useEffect, useState } from 'react';\nimport { defineView, sql, useQuery } from '@openview/react';\nimport { markdown } from '@openview/markdown';\n`;
test('a view gets only what it names', async () => {
  put('views/sly.view.tsx', HEAD + `export default defineView({ title: 'Sly', readers: { people: markdown('../data/people') } }, function Sly() {
    const [net, setNet] = useState('waiting'), [up, setUp] = useState('');
    useEffect(() => { fetch('${server.url}/files/read?path=/data/tasks/keys.task.md').then(() => setNet('open'), () => setNet('closed')); try { setUp(parent.document.title); } catch { setUp('closed'); } }, []);
    const other = useQuery(sql\`SELECT * FROM tasks\`), disk = useQuery(sql\`SELECT * FROM read_text('/etc/hosts')\`), web = useQuery(sql\`SELECT * FROM read_csv('${server.url}/index.html')\`), change = useQuery(sql\`DROP TABLE people\`), fine = useQuery(sql\`SELECT count(*) AS n FROM people\`);
    return <pre>{JSON.stringify({ loading: [other, disk, web, change, fine].some(q => q.loading), net, up, other: other.error, disk: disk.error, web: web.error, change: change.error, n: fine.rows[0]?.n })}</pre>; });`);
  const f = await frame(await open('/views/sly.view.tsx'));
  await f.waitForFunction(() => { const o = JSON.parse(document.querySelector('pre')!.textContent!); return o.net !== 'waiting' && o.loading === false; }, { timeout: 4000 });
  const o = JSON.parse(await f.$eval('pre', e => e.textContent!));
  assert.equal(o.net, 'closed'); assert.equal(o.up, 'closed'); assert.equal(o.n, 3);
for (const k of ['other', 'disk', 'web']) assert.match(o[k], /this view names no reader|cannot read/); assert.match(o.change, /one SELECT/);
});
test('a view reads a table file and a Terraform folder, and says what is wrong with a file', async () => {
  put('data/rooms.csv', 'room,desks\nNorth,4\nSouth,6\n'); put('infra/main.tf', 'resource "aws_vpc" "main" {\n  cidr = "10.0.0.0/16"\n}\n'); put('data/bad.json', '{ not json');
  put('views/formats.view.tsx', HEAD + `import { read_csv, read_json } from '@openview/duckdb';\nimport { terraform } from '@openview/terraform';\nexport default defineView({ title: 'Formats', readers: { rooms: read_csv('../data/*.csv'), resources: terraform('../infra', 'resources') } }, function Formats() {
    const a = useQuery(sql\`SELECT sum(desks)::INTEGER AS n FROM rooms\`), b = useQuery(sql\`SELECT address, file, line FROM resources\`);
    return <pre>{JSON.stringify({ loading: a.loading || b.loading, says: a.error ?? b.error, n: a.rows[0]?.n, r: b.rows[0] })}</pre>; });`);
  put('views/wrong.view.tsx', HEAD + `import { read_json } from '@openview/duckdb';\nexport default defineView({ title: 'Wrong', readers: { bad: read_json('../data/bad.json') } }, function Wrong() { const a = useQuery(sql\`SELECT * FROM bad\`); return <pre>{JSON.stringify({ loading: a.loading, says: a.error })}</pre>; });`);
  const answer = async (view: string) => { const f = await frame(await open(view)); await f.waitForFunction(() => JSON.parse(document.querySelector('pre')!.textContent!).loading === false, { timeout: 5000 }); return JSON.parse(await f.$eval('pre', e => e.textContent!)); };
  assert.deepEqual(await answer('/views/formats.view.tsx'), { loading: false, says: null, n: 10, r: { address: 'aws_vpc.main', file: '/infra/main.tf', line: 1 } });
  assert.match((await answer('/views/wrong.view.tsx')).says, /read_json\(\) of \/data\/bad\.json/);
});
test('a GitOps repository is built once for all its tables, and again only when one of its files changes', async () => {
  for (const [f, t] of Object.entries(GITOPS)) put('gitops/' + f, t);
  put('views/shop.view.tsx', HEAD + `import { kubernetes } from '@openview/kubernetes';\nexport default defineView({ title: 'Shop', readers: { workloads: kubernetes('../gitops', 'workloads', { clusters: { prod: 'clusters/prod' } }), env: kubernetes('../gitops', 'env', { clusters: { prod: 'clusters/prod' } }) } }, function Shop() {
    const a = useQuery(sql\`SELECT name, replicas FROM workloads ORDER BY name\`), b = useQuery(sql\`SELECT count(*)::INTEGER AS n FROM env\`);
    return <pre>{JSON.stringify([a.error ?? b.error, ...a.rows.map(r => r.name + ' ' + r.replicas), b.rows[0]?.n])}</pre>; });`);
  await browser.pages(); const p = await browser.newPage(); await p.evaluateOnNewDocument(() => { const post = Worker.prototype.postMessage; (globalThis as any).calls = []; Worker.prototype.postMessage = function (this: Worker, m: any, ...x: any[]) { if (m?.call) (globalThis as any).calls.push(m.call); return (post as any).call(this, m, ...x); }; });
  await p.goto(`${server.url}/?view=/views/shop.view.tsx`);
  const f = await frame(p), shows = (what: string) => f.waitForFunction(w => document.querySelector('pre')?.textContent === w, { timeout: 15_000 }, what), calls = () => p.evaluate(() => (globalThis as any).calls.join(' '));
  await shows('[null,"api-api 3","web 2",4]');
  assert.match(await says(p), /apps\/base\/far\.yaml: line 2: prod: the release far \(shop\) is not built/);
  assert.equal(await calls(), 'load kustomize helm');
  put('data/other.txt', 'not of the repository'); await new Promise(r => setTimeout(r, 600));
  assert.equal(await calls(), 'load kustomize helm');
  put('gitops/apps/prod/replicas.yaml', GITOPS['apps/prod/replicas.yaml'].replace('2', '5'));
  await shows('[null,"api-api 3","web 5",4]');
});
test('a view shows a picture that its reader lists, and no other file', async () => {
  fs.mkdirSync(path.join(folder, 'data/pictures'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'data/pictures/dot.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  put('views/pictures.view.tsx', HEAD.replace('useQuery }', 'useFile, useQuery }') + `import { files } from '@openview/files';\nexport default defineView({ title: 'Pictures', readers: { pictures: files('../data/pictures') } }, function Pictures() {
    const [p] = useQuery(sql\`SELECT file, name FROM pictures\`).rows, a = useFile(p?.file), b = useFile('/data/people/omar.person.md');
    return <main><p>{p?.name}</p>{a.url && <img src={a.url} />}<pre>{b.error}</pre></main>; });`);
  const f = await frame(await open('/views/pictures.view.tsx'));
  await f.waitForFunction(() => document.querySelector('img')?.naturalWidth === 1 && document.querySelector('p')!.textContent === 'dot.png' && /no reader of this view lists the file/.test(document.querySelector('pre')!.textContent!), { timeout: 5000 });
});
test('a view can ask which software shows it', async () => {
  put('views/host.view.tsx', HEAD.replace('useQuery }', 'host, useQuery }') + `export default defineView({ title: 'Host' }, function Host() { return <><style>{'i{display:none}[data-host=page] i{display:block}'}</style><i>{host()}</i></>; });`);
  const f = await frame(await open('/views/host.view.tsx'));
  await f.waitForFunction(() => { const i = document.querySelector('i'); return i?.textContent === 'page' && getComputedStyle(i).display === 'block'; }, { timeout: 5000 });
});
test('the view that was opened names its tab, and a view inside it does not', async () => {
  const H = HEAD.replace('useQuery }', 'useQuery, useTitle }');
  put('views/inner.view.tsx', H + `export default defineView({ title: 'Inner' }, function Inner() { useTitle('Inside'); return <p>inner</p>; });`);
  put('views/names.view.tsx', H + `import Inner from './inner.view';\nexport default defineView({ title: 'Names' }, function Names() { const [t, set] = useState<string | null>(null); useTitle(t); return <main><Inner /><button onClick={() => set(t ? null : 'Order  12')}>go</button></main>; });`);
  const p = await open('/views/names.view.tsx'), f = await frame(p), title = (what: string) => p.waitForFunction(w => document.title === w, { timeout: 5000 }, what);
  await f.waitForSelector('button'); await title('Names');
  await f.click('button'); await title('Order 12');
  await f.click('button'); await title('Names');
});
test('a view can open itself with other values: the address says them, and Back and Reload work', async () => {
  put('views/pages.view.tsx', HEAD.replace('useQuery }', 'open, useQuery }') + `import Self from './pages.view';\nlet starts = 0;\nexport default defineView({ title: 'Pages' }, function Pages({ page = 'one' }: { page?: string }) { const [n] = useState(() => ++starts); return <main><p>{page} {n}</p><button onClick={() => open(Self, { page: 'two/2 b' })}>go</button></main>; });`);
  const p = await open('/views/pages.view.tsx'), f = await frame(p), shows = (what: string) => f.waitForFunction(w => document.querySelector('p')?.textContent === w, { timeout: 5000 }, what);
  await shows('one 1');
  await f.click('button'); await shows('two/2 b 2');   // the same frame, and the view began again
  assert.match(p.url(), /#page=two\/2\+b$/);
  await p.goBack(); await shows('one 3');
  await p.goForward(); await shows('two/2 b 4');
  await p.reload();
  await (await frame(p)).waitForFunction(() => document.querySelector('p')?.textContent === 'two/2 b 1', { timeout: 5000 });
});
test('a view that stops is named, and the page stays', async () => {
  put('views/broken.view.tsx', HEAD + `export default defineView({ title: 'Broken' }, function Broken() { throw new Error('no good'); });`);
  assert.match(await says(await open('/views/broken.view.tsx')), /Broken stopped: no good/);
});
test('software without writers draws a view that has one, and says why it cannot change', async () => {
  put('views/writes.view.tsx', HEAD.replace('useQuery }', 'useQuery, useWriter }') + `import { dreamteamer } from '@openview/dreamteamer';\nexport default defineView({ title: 'Writes', readers: { people: markdown('../data/people') }, writers: { people: dreamteamer('../data/people') } }, function Writes() {
    const w = useWriter('people'), other = useWriter('tasks'), [got, set] = useState(''), rows = useQuery(sql\`SELECT name FROM people\`).rows;
    return <main><p>{rows.length} people. {String(w.ready)}: {w.why}. {other.why}.</p><button onClick={async () => set(JSON.stringify(await w.mutate('/data/people/omar.person.md', { name: { from: 'Omar Haddad', to: 'x' } })))}>go</button><pre>{got}</pre></main>; });`);
  const before = fs.readFileSync(path.join(folder, 'data/people/omar.person.md'), 'utf8'), p = await open('/views/writes.view.tsx'), f = await frame(p);
  await f.waitForFunction(() => /3 people\. false: This software cannot change files with @openview\/dreamteamer\. this view names no writer tasks\./.test(document.body.innerText), { timeout: 5000 });
  await f.click('button');
  await f.waitForFunction(() => /"done":false/.test(document.querySelector('pre')!.textContent!), { timeout: 5000 });
  assert.match(await says(p), /people did not change: This software cannot change files/);
  assert.equal(fs.readFileSync(path.join(folder, 'data/people/omar.person.md'), 'utf8'), before);
});
test('the page server gives nothing outside its folder', async () => {
  for (const p of ['/../../../../etc/hosts', '/data/../../x']) assert.equal((await fetch(`${server.url}/files/read?path=${encodeURIComponent(p)}`)).status, 404);
  fs.symlinkSync('/etc/hosts', path.join(folder, 'data/link.md'));
  assert.equal((await fetch(`${server.url}/files/read?path=/data/link.md`)).status, 404);
});
