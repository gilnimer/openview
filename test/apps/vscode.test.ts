// The extension in the VS Code of this computer, with settings of its own. A window opens for some seconds.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import test, { after, before } from 'node:test';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { ROOT, changes, drawing, example, media, sameBoard, text, until } from './example.ts';

const VSCODE = process.env.VSCODE ?? '/Applications/Visual Studio Code.app/Contents/MacOS/Code';
const { r, tasks, folder, put, remove } = example();
let program: ChildProcess, browser: Browser, window: Page;
const frames = () => window.frames();
const tab = (name: string) => until(`the tab ${name}`, () => window.evaluate(n => { const t = [...document.querySelectorAll<HTMLElement>('.tab')].find(e => e.textContent?.includes(n)); t?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); return !!t; }, name));
before(async () => {
  const user = path.join(folder, 'u'), port = await new Promise<number>(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as net.AddressInfo; s.close(() => ok(port)); }); });
  fs.mkdirSync(path.join(user, 'User'), { recursive: true });
  fs.writeFileSync(path.join(user, 'User/settings.json'), JSON.stringify({ 'workbench.editorAssociations': { '*.view.tsx': 'openview.view' }, 'workbench.startupEditor': 'none', 'telemetry.telemetryLevel': 'off', 'update.mode': 'none', 'workbench.colorTheme': 'Default Dark Modern', 'chat.disableAIFeatures': true, 'workbench.secondarySideBar.defaultVisibility': 'hidden' }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VSCODE_|ELECTRON_)/.test(k)));
  program = spawn(VSCODE, [`--user-data-dir=${user}`, `--extensions-dir=${path.join(folder, 'x')}`, `--extensionDevelopmentPath=${path.join(ROOT, 'apps/vscode')}`, `--remote-debugging-port=${port}`,
    '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--new-window', tasks, r.at('views/media.view.tsx'), r.at('views/tasks.view.tsx'), path.join(tasks, 'views/board.view.tsx')], { env, stdio: 'ignore' });
  browser = await until('VS Code', () => puppeteer.connect({ browserURL: `http://127.0.0.1:${port}`, defaultViewport: null }), 30_000);
  window = await until('its window', async () => (await browser.pages()).find(p => p.url().includes('workbench.html')), 30_000);
});
after(async () => { await browser?.disconnect(); if (program) { const gone = new Promise(r => program.once('exit', r)); program.kill(); await gone; } remove(); });

test('the board opens in place of the code, in the colours of the theme', async () => {
  await tab('board.view.tsx');
  const f = await drawing(frames, 'done 2');
  await sameBoard(f);
  assert.equal(await f.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(31, 31, 31)');
  if (process.env.SHOTS) await window.screenshot({ path: path.join(process.env.SHOTS, 'vscode.png') });
});
test('a filter asks again, and a click opens a task in a tab of its own', async () => {
  const f = await drawing(frames, 'done 2');
  await f.select('select', path.join(tasks, 'data/people/omar.person.md'));
  await until('the filter', async () => (await f.$$('.board button')).length === 2);
  await f.evaluate(() => (document.querySelector('.board button') as HTMLElement).click());
  assert.match(await text(await drawing(frames, 'to-do · omar ·')), /to-do · omar · 2027-01-12/);
  await until('two tabs', () => window.evaluate(() => { const t = [...document.querySelectorAll('.tab')].map(e => e.textContent); return t.some(x => x?.includes('board.view.tsx')) && t.some(x => x?.includes('Task')); }));
});
test('a changed file is drawn again', async () => {
  const f = await drawing(frames, 'Office move Everyone');
  await f.select('select', '');
  put('data/tasks/plant-tree.task.md', t => t.replace('to-do', 'done'));
  await drawing(frames, 'done 3');
});
test('a picture shows and a film plays', async () => {
  await tab('media.view.tsx');
  await media(frames);
});
test('a view changes a record after a person allows it', async () => {
  await changes(r, async again => {
    if (again) await window.$eval('.tab.active', e => (e as HTMLElement).focus()), await window.keyboard.press('F1'), await until('the command line', () => window.$('.quick-input-widget:not([style*="display: none"]) input')), await window.keyboard.type('Developer: Reload Webviews'), await new Promise(ok => setTimeout(ok, 500)), await window.keyboard.press('Enter'), await new Promise(ok => setTimeout(ok, 1000));
    await tab('tasks.view.tsx');
    return frames;
  }, async () => { await tab('board.view.tsx'); await drawing(frames, 'doing 3 Order'); await tab('tasks.view.tsx'); }, async () => { if (process.env.SHOTS) await window.screenshot({ path: path.join(process.env.SHOTS, 'vscode-ask.png') }); });
});
test('nothing outside the open folder is read', async () => {
  await tab('board.view.tsx');
  put('views/board.view.tsx', () => fs.readFileSync(path.join(tasks, 'views/out.view.tsx'), 'utf8'));
  assert.match(await text(await drawing(frames, 'is outside the open')), /is outside the open folder records/);
  // a link in the folder that leads out of it
  fs.symlinkSync(path.join(folder, 'outside.md'), path.join(tasks, 'parts/leak.css'));
  put('views/board.view.tsx', t => `import '../parts/leak.css';\n${t}`);
  await until('the refusal', async () => { for (const f of frames()) if (/leak\.css is a link to a place outside the open folder/.test(await f.evaluate(() => document.body.innerText).catch(() => ''))) return true; });
});
