// The Chrome extension on real file:// addresses. Chrome itself refuses to load an extension from the command line, so
// this needs Chromium: set CHROMIUM, or have the one of Playwright.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { pathToFileURL } from 'node:url';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { setup } from '../../packages/dreamteamer/src/setup.ts';
import { ROOT, changes, drawing, example, media, sameBoard, text, until } from './example.ts';

const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
const CHROMIUM = process.env.CHROMIUM ?? fs.readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort().reverse().map(d => path.join(cache, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find(f => fs.existsSync(f))!;
const { r, tasks, folder, put, remove } = example(), ext = path.join(ROOT, 'apps/chrome/dist');
const data = path.join(folder, 'browser');
let browser: Browser;
const web: string[] = [];
before(async () => {
  browser = await puppeteer.launch({ executablePath: CHROMIUM, headless: true, userDataDir: data, args: ['--no-first-run', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  const first = await browser.waitForTarget(t => t.url().endsWith('/options.html'), { timeout: 10_000 });   // it opens after an install and takes the front
  const options = (await first.page())!;
  await until('the options page', () => options.$eval('#files', e => e.textContent!.startsWith('Ready')));
  await options.close();
});
after(async () => { await browser?.close(); remove(); });

async function open(view: string): Promise<Page> {
  const p = await browser.newPage(); await p.bringToFront(); await p.setViewport({ width: 1100, height: 700 });
  p.on('request', r => { if (/^(https?|wss?):/.test(r.url())) web.push(r.url()); });
  await p.goto(pathToFileURL(path.join(tasks, view)).href);
  return p;
}
const outer = (p: Page) => until('the page of the extension', async () => p.frames().find(f => /\/view\.html/.test(f.url())));

test('it asks for the folder, draws the board, opens a task, and goes back', async () => {
  const p = await open('views/board.view.tsx'), v = await outer(p);
  await until('the question', () => v.$eval('#ask', e => !(e as HTMLElement).hidden));
  assert.deepEqual((await v.$$eval('#ask button', b => b.map(x => x.textContent!))).slice(0, 3), [path.join(tasks, 'views'), tasks, folder]);
  await v.$$eval('#ask button', b => (b[1] as HTMLElement).click());
  let f = await drawing(() => p.frames(), 'done 2');
  await sameBoard(f);
  await until('the title', async () => (await p.title()) === 'Office move');
  if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'chrome.png') });
  await f.select('select', '/' + path.join(tasks, 'data/people/omar.person.md').slice(1));
  await until('the filter', async () => (await f.$$('.board button')).length === 2);
  await f.click('.board button');
  assert.match(await text(await drawing(() => p.frames(), 'to-do · omar ·')), /to-do · omar · 2027-01-12/);
  assert.match(p.url(), /task\.view\.tsx#/);
  await p.goBack();
  await sameBoard(await drawing(() => p.frames(), 'done 2'));
});
test('a changed file is drawn again, and so is a changed view', async () => {
  const p = await open('views/board.view.tsx');
  await drawing(() => p.frames(), 'done 2');
  put('data/tasks/plant-tree.task.md', t => t.replace('to-do', 'done'));
  await drawing(() => p.frames(), 'done 3');
  put('views/board.view.tsx', t => t.replace('<h1>Office move</h1>', '<h1>Changed</h1>'));
  await drawing(() => p.frames(), 'Changed');
});
test('a picture shows and a film plays', async () => {
  const p = await open('views/media.view.tsx');
  await media(() => p.frames());
});
test('nothing outside the folder is read, and the web is never asked', async () => {
  const p = await open('views/out.view.tsx');
  assert.match(await text(await drawing(() => p.frames(), 'outside')), /is outside .*the folder that this view may read/);
  assert.deepEqual(web, []);
});
test('the code is one click away', async () => {
  const p = await open('views/board.view.tsx'), v = await outer(p);
  await drawing(() => p.frames(), 'done');
  await v.click('#code');
  assert.ok(await until('the code', () => p.evaluate(() => document.querySelector('iframe')!.style.display === 'none' && document.body.innerText.includes('defineView'))));
});
test('without its setup, the writer says so and the view still draws', async () => {
  const p = await open('views/tasks.view.tsx'), f = await drawing(() => p.frames(), 'Buy a tree');
  await until('the reason', async () => /Chrome could not start the dreamteamer writer: .*see “Change records” in the README/.test(await text(f)));
});
test('a view changes a record after a person allows it', async () => {
  setup('chrome', [r.root], path.join(ROOT, 'packages/dreamteamer/dist/openview-dreamteamer.mjs'), path.join(folder, 'home'), data);
  let p: Page;
  const board = await open('views/board.view.tsx');
  await drawing(() => board.frames(), 'done');
  await changes(r, async () => { await p?.close(); p = await open('views/tasks.view.tsx'); return () => p.frames(); }, async () => { await board.bringToFront(); await drawing(() => board.frames(), 'doing 3 Order'); await p.bringToFront(); }, async () => { if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'chrome-ask.png') }); });
  assert.deepEqual(web, []);
});
