// The example in a real browser: the plain page, the engine, and the files on disk.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
// @ts-ignore a plain script
import { serve } from '../apps/page/serve.mjs';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let browser: Browser, server: { url: string; close(): void }, folder: string;
const put = (file: string, text: string) => { const f = path.join(folder, file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

before(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'openview-'));
  fs.cpSync(path.join(import.meta.dirname, '../examples/tasks'), folder, { recursive: true, filter: f => !f.includes('node_modules') });
  server = await serve(folder);
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});
after(async () => { await browser?.close(); server?.close(); });

async function open(view: string, values = {}): Promise<Page> {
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
  await f.select('select', '/data/people/omar.md');
  await f.waitForFunction(() => document.querySelectorAll('.board button').length === 2);
  await f.click('.board button');
  await p.waitForFunction(() => document.title === 'Task');
  assert.match(await (await frame(p)).$eval('main', e => e.textContent!), /Move the two servers.*to-do · omar · 2027-01-12/);
  await p.goBack();
  await p.waitForFunction(() => document.title === 'Office move');
});
test('the engine says what could not be read', async () => {
  const p = await open('/views/board.view.tsx');
  assert.match(await says(p), /1 thing in the files could not be read.*keys\.md: it has no heading/);
});
test('a changed file is drawn again', async () => {
  const p = await open('/views/board.view.tsx'), f = await frame(p), file = 'data/tasks/plant-tree.md';
  put(file, fs.readFileSync(path.join(folder, file), 'utf8').replace('to-do', 'done'));
  await f.waitForFunction(() => document.querySelectorAll('h2')[2].textContent === 'done 3', { timeout: 5000 });
});
test('a view that needs a value says so', async () => { assert.match(await says(await open('/views/task.view.tsx')), /needs file: the file of a task/); });

const HEAD = `import { useEffect, useState } from 'react';\nimport { defineView, sql, useQuery } from '@openview/react';\nimport { markdown } from '@openview/markdown';\n`;
test('a view gets only what it names', async () => {
  put('views/sly.view.tsx', HEAD + `export default defineView({ title: 'Sly', sources: { people: markdown('../data/people') } }, function Sly() {
    const [net, setNet] = useState('waiting'), [up, setUp] = useState('');
    useEffect(() => { fetch('${server.url}/files/read?path=/data/tasks/keys.md').then(() => setNet('open'), () => setNet('closed')); try { setUp(parent.document.title); } catch { setUp('closed'); } }, []);
    const other = useQuery(sql\`SELECT * FROM tasks\`), disk = useQuery(sql\`SELECT * FROM read_text('/etc/hosts')\`), web = useQuery(sql\`SELECT * FROM read_csv('${server.url}/index.html')\`), change = useQuery(sql\`DROP TABLE people\`), fine = useQuery(sql\`SELECT count(*) AS n FROM people\`);
    return <pre>{JSON.stringify({ loading: [other, disk, web, change, fine].some(q => q.loading), net, up, other: other.error, disk: disk.error, web: web.error, change: change.error, n: fine.rows[0]?.n })}</pre>; });`);
  const f = await frame(await open('/views/sly.view.tsx'));
  await f.waitForFunction(() => { const o = JSON.parse(document.querySelector('pre')!.textContent!); return o.net !== 'waiting' && o.loading === false; }, { timeout: 4000 });
  const o = JSON.parse(await f.$eval('pre', e => e.textContent!));
  assert.equal(o.net, 'closed'); assert.equal(o.up, 'closed'); assert.equal(o.n, 3);
for (const k of ['other', 'disk', 'web']) assert.match(o[k], /this view has no source|cannot read/); assert.match(o.change, /one SELECT/);
});
test('a view that stops is named, and the page stays', async () => {
  put('views/broken.view.tsx', HEAD + `export default defineView({ title: 'Broken' }, function Broken() { throw new Error('no good'); });`);
  assert.match(await says(await open('/views/broken.view.tsx')), /Broken stopped: no good/);
});
test('the page server gives nothing outside its folder', async () => {
  for (const p of ['/../../../../etc/hosts', '/data/../../x']) assert.equal((await fetch(`${server.url}/files/read?path=${encodeURIComponent(p)}`)).status, 404);
  fs.symlinkSync('/etc/hosts', path.join(folder, 'data/link.md'));
  assert.equal((await fetch(`${server.url}/files/read?path=/data/link.md`)).status, 404);
});
