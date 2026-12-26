// The example in a real browser: the plain page, the engine, and the files on disk.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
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
  await f.waitForFunction(() => document.querySelectorAll('.board button').length === 2);
  await f.click('.board button');
  await p.waitForFunction(() => document.title === 'Task');
  assert.match(await (await frame(p)).$eval('main', e => e.textContent!), /Move the two servers.*to-do · omar · 2027-01-12/);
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
test('a view shows a picture that its reader lists, and no other file', async () => {
  fs.mkdirSync(path.join(folder, 'data/pictures'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'data/pictures/dot.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  put('views/pictures.view.tsx', HEAD.replace('useQuery }', 'useFile, useQuery }') + `import { files } from '@openview/files';\nexport default defineView({ title: 'Pictures', readers: { pictures: files('../data/pictures') } }, function Pictures() {
    const [p] = useQuery(sql\`SELECT file, name FROM pictures\`).rows, a = useFile(p?.file), b = useFile('/data/people/omar.person.md');
    return <main><p>{p?.name}</p>{a.url && <img src={a.url} />}<pre>{b.error}</pre></main>; });`);
  const f = await frame(await open('/views/pictures.view.tsx'));
  await f.waitForFunction(() => document.querySelector('img')?.naturalWidth === 1 && document.querySelector('p')!.textContent === 'dot.png' && /no reader of this view lists the file/.test(document.querySelector('pre')!.textContent!), { timeout: 5000 });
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
