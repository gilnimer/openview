// The extension in the VS Code of this computer, with settings of its own. A window opens for some seconds.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import test, { after, before } from 'node:test';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { ROOT, drawing, example, sameBoard, text, until } from './example.ts';

const VSCODE = process.env.VSCODE ?? '/Applications/Visual Studio Code.app/Contents/MacOS/Code';
const { tasks, folder, put, remove } = example();
let program: ChildProcess, browser: Browser, window: Page;
const frames = () => window.frames();
before(async () => {
  const user = path.join(folder, 'u'), port = await new Promise<number>(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as net.AddressInfo; s.close(() => ok(port)); }); });
  fs.mkdirSync(path.join(user, 'User'), { recursive: true });
  fs.writeFileSync(path.join(user, 'User/settings.json'), JSON.stringify({ 'workbench.editorAssociations': { '*.view.tsx': 'openview.view' }, 'workbench.startupEditor': 'none', 'telemetry.telemetryLevel': 'off', 'update.mode': 'none', 'workbench.colorTheme': 'Default Dark Modern', 'chat.disableAIFeatures': true, 'workbench.secondarySideBar.defaultVisibility': 'hidden' }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VSCODE_|ELECTRON_)/.test(k)));
  program = spawn(VSCODE, [`--user-data-dir=${user}`, `--extensions-dir=${path.join(folder, 'x')}`, `--extensionDevelopmentPath=${path.join(ROOT, 'apps/vscode')}`, `--remote-debugging-port=${port}`,
    '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--new-window', tasks, '--goto', path.join(tasks, 'views/board.view.tsx')], { env, stdio: 'ignore' });
  browser = await until('VS Code', () => puppeteer.connect({ browserURL: `http://127.0.0.1:${port}`, defaultViewport: null }), 30_000);
  window = await until('its window', async () => (await browser.pages()).find(p => p.url().includes('workbench.html')), 30_000);
});
after(async () => { await browser?.disconnect(); if (program) { const gone = new Promise(r => program.once('exit', r)); program.kill(); await gone; } remove(); });

test('the board opens in place of the code, in the colours of the theme', async () => {
  const f = await drawing(frames, 'done 2');
  await sameBoard(f);
  assert.equal(await f.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(31, 31, 31)');
  if (process.env.SHOTS) await window.screenshot({ path: path.join(process.env.SHOTS, 'vscode.png') });
});
test('a filter asks again, and a click opens a task in a tab of its own', async () => {
  const f = await drawing(frames, 'done 2');
  await f.select('select', path.join(tasks, 'data/people/omar.md'));
  await until('the filter', async () => (await f.$$('.board button')).length === 2);
  await f.evaluate(() => (document.querySelector('.board button') as HTMLElement).click());
  assert.match(await text(await drawing(frames, 'to-do · omar ·')), /to-do · omar · 2027-01-12/);
  await until('two tabs', () => window.evaluate(() => { const t = [...document.querySelectorAll('.tab')].map(e => e.textContent); return t.some(x => x?.includes('board.view.tsx')) && t.some(x => x?.includes('Task')); }));
});
test('a changed file is drawn again', async () => {
  const f = await drawing(frames, 'Office move');
  await f.select('select', '');
  put('data/tasks/plant-tree.md', t => t.replace('to-do', 'done'));
  await drawing(frames, 'done 3');
});
test('nothing outside the open folder is read', async () => {
  put('views/board.view.tsx', () => fs.readFileSync(path.join(tasks, 'views/out.view.tsx'), 'utf8'));
  assert.match(await text(await drawing(frames, 'outside')), /is outside the open folder tasks/);
  // a link in the folder that leads out of it
  fs.symlinkSync(path.join(folder, 'outside.md'), path.join(tasks, 'parts/leak.css'));
  put('views/board.view.tsx', t => `import '../parts/leak.css';\n${t}`);
  await until('the refusal', async () => { for (const f of frames()) if (/leak\.css is a link to a place outside the open folder/.test(await f.evaluate(() => document.body.innerText).catch(() => ''))) return true; });
});
