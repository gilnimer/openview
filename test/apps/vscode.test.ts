// The extension in the VS Code of this computer, with settings of its own. A window opens for some seconds.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import test, { after, before } from 'node:test';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { ROOT, changes, drawing, example, media, sameBoard, text, until, wait } from './example.ts';

const VSCODE = process.env.VSCODE ?? '/Applications/Visual Studio Code.app/Contents/MacOS/Code';
const { r, tasks, folder, put, remove } = example();
let program: ChildProcess, browser: Browser, window: Page;
const frames = () => window.frames();
const tab = (name: string) => until(`the tab ${name}`, () => window.evaluate(n => { const t = [...document.querySelectorAll<HTMLElement>('.tab')].find(e => e.dataset.resourceName === n); t?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); return !!t; }, name));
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
  await until('the filter', async () => (await f.$$('[data-slot=card] button')).length === 2);
  await f.evaluate(() => (document.querySelector('[data-slot=card] button') as HTMLElement).click());
  assert.match(await text(await drawing(frames, 'to-do omar 2027')), /to-do\s+omar\s+2027-01-12/);
  // each tab has the title of what it shows
  await until('two tabs', () => window.evaluate(() => { const t = [...document.querySelectorAll('.tab')].map(e => e.textContent?.trim()); return t.includes('Office move') && t.includes('Move the two servers'); }));
});
test('a changed file is drawn again', async () => {
  const f = await drawing(frames, 'Everyone Dana');
  await f.select('select', '');
  put('data/tasks/plant-tree.task.md', t => t.replace('to-do', 'done'));
  await drawing(frames, 'done 3');
});
test('a picture shows, a film plays, each format gives its rows, and the view knows its host', async () => {
  await tab('media.view.tsx');
  await media(frames, 'vscode');
});
const ROWS = '[id="workbench.view.extension.openview"] .monaco-list-row';
const lines = () => window.evaluate(s => [...document.querySelectorAll(s)].map(e => `${e.getAttribute('aria-level')} ${e.querySelector('.label-name')?.textContent} ${e.querySelector('.label-description')?.textContent ?? ''}`.trim()), ROWS);
const shows = async (what: string[]) => until('the lines', async () => JSON.stringify(await lines()) === JSON.stringify(what), 6000).catch(async () => assert.deepEqual(await lines(), what));
const press = (title: string, what: string) => window.evaluate((s, t, w) => { const row = [...document.querySelectorAll(s)].find(e => e.querySelector('.label-name')?.textContent === t)!; (row.querySelector(w) as HTMLElement).click(); }, ROWS, title, what);
const inFront = () => window.evaluate(() => `${document.querySelector('.editor-group-container.active .tab.active')?.textContent?.trim()}${document.querySelector('.editor-group-container.active .monaco-editor') ? ' as code' : ''}`);
const front = (what: RegExp) => until(`${what} in front`, async () => what.test(await inFront()), 6000).catch(async () => assert.match(await inFront(), what));
test('the panel lists the views, and below each one the views it is made of', async () => {
  const usual = ['1 Media', '1 Office move', '1 Out', '1 Pages', '1 Tasks of the move', '1 Opened by other views'];
  await window.click('.activitybar [aria-label="Open View"]');
  await shows(usual);
  // a view that is made of others, in the order it imports them, one of them through a part; and one that is no view
  const { mkdirSync, writeFileSync, rmSync } = fs, more = path.join(tasks, 'more');
  mkdirSync(more);
  writeFileSync(path.join(more, 'part.tsx'), `import Out from '../views/out.view';\nexport default () => <Out />;`);
  writeFileSync(path.join(more, 'main.view.tsx'), `import { defineView } from '@openview/react';\nimport Tasks from '../views/tasks.view';\nimport Task from '../views/task.view';\nimport Part from './part';\nexport default defineView({ title: 'Everything' }, () => <><Tasks /><Part /><Task task="" /></>);`);
  writeFileSync(path.join(more, 'old.view.tsx'), 'export default 1;');
  await shows(['1 Everything more', '2 Tasks of the move', '2 Out', '1 Media views', '1 Office move views', '1 old.view.tsx cannot open', '1 Pages views', '1 Opened by other views']);
  if (process.env.SHOTS) await window.screenshot({ path: path.join(process.env.SHOTS, 'vscode-panel.png') });
  rmSync(more, { recursive: true });   // a folder that goes takes its views along
  await shows(usual);
});
test('a line opens its view or its code, and the line of the tab in front is marked', async () => {
  await press('Out', '.label-name'); await front(/^Out$/);
  await press('Out', '[aria-label="Open the code"]'); await front(/^out\.view\.tsx as code$/);
  await press('Opened by other views', '.label-name');
  await until('its lines', async () => (await lines()).includes('2 Task'));
  await press('Task', '.label-name'); await front(/^task\.view\.tsx as code$/);
  await tab('board.view.tsx');
  await until('the mark', () => window.evaluate(s => document.querySelector(s + '.selected .label-name')?.textContent === 'Office move', ROWS));
  await window.evaluate(() => { for (const t of document.querySelectorAll<HTMLElement>('.tab')) if (/^(out|task)\.view/.test(t.dataset.resourceName ?? '')) (t.querySelector('.tab-actions .action-label') as HTMLElement)?.click(); });
});
test('one key switches between the view and its code, in the same tab', async () => {
  const tabs = () => window.evaluate(() => document.querySelectorAll('.tab').length), before = await tabs();
  const key = async () => { await window.$eval('.tab.active', e => (e as HTMLElement).focus()); await window.keyboard.down('Meta'); await window.keyboard.down('Shift'); await window.keyboard.press('KeyV'); await window.keyboard.up('Shift'); await window.keyboard.up('Meta'); };
  await tab('board.view.tsx');
  await key(); await front(/^board\.view\.tsx as code$/); await until('one tab', async () => (await tabs()) === before);
  await key(); await front(/^Office move$/); await until('one tab', async () => (await tabs()) === before);
});
test('a second task takes the place of the first in its tab, and Back returns to it', async () => {
  const pick = async (n: number) => {
    await tab('board.view.tsx');
    const f = await drawing(frames, 'Everyone Dana');
    return until('a task on the board', () => f.evaluate(i => { const b = document.querySelectorAll<HTMLElement>('[data-slot=card] button')[i]; b?.click(); return b?.innerText; }, n));
  };
  const task = (title: string) => until(`the task ${title}`, async () => { for (const f of frames()) if (await f.evaluate(t => document.querySelector('main h1')?.textContent === t, title).catch(() => false)) return true; }, 6000);
  const first = await pick(0); await task(first);
  const second = await pick(1); await task(second);
  assert.notEqual(first, second);
  await until('the title of the second task', async () => (await inFront()) === second);
  assert.equal(await window.evaluate(a => [...document.querySelectorAll('.tab')].filter(t => a.includes(t.textContent!.trim())).length, [first, second]), 1);
  await until('Back', () => window.evaluate(() => { const b = document.querySelector<HTMLElement>('.editor-group-container.active .editor-actions [aria-label="Back"]'); b?.click(); return !!b; }), 6000);
  await task(first);
  await until('its title', async () => (await inFront()) === first);
  // the task of an earlier test is before it, and nothing is before that one
  await until('no Back any more', () => window.evaluate(() => { const b = document.querySelector<HTMLElement>('.editor-group-container.active .editor-actions [aria-label="Back"]'); b?.click(); return !b; }), 6000);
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
test('a view reads all the folders that are open in the window, and nothing outside them', async () => {
  const second = path.join(folder, 'second'), both = path.join(folder, 'both.code-workspace'), all = path.join(second, 'all.view.tsx'), here = path.relative(second, tasks);
  const view = (folder: string) => `import { defineView, sql, useQuery } from '@openview/react';\nimport { markdown } from '@openview/markdown';\nexport default defineView({ title: 'Both', readers: { tasks: markdown('${folder}') } }, function Both() { const q = useQuery(sql\`SELECT count(*) AS n FROM tasks WHERE status = 'later'\`); return <main>{q.error ?? \`later: \${q.rows?.[0]?.n}\`}</main>; });`;
  fs.mkdirSync(second);
  fs.writeFileSync(all, view(`${here}/data/tasks`));
  fs.writeFileSync(both, JSON.stringify({ folders: [{ path: tasks }, { path: second }], settings: {} }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VSCODE_|ELECTRON_)/.test(k)));
  spawn(VSCODE, [`--user-data-dir=${path.join(folder, 'u')}`, `--extensions-dir=${path.join(folder, 'x')}`, '--reuse-window', both, all], { env, stdio: 'ignore' });
  window = await until('the window with both folders', async () => { for (const p of await browser.pages()) if (p.url().includes('workbench.html') && await p.$('.tab[data-resource-name="all.view.tsx"]')) return p; }, 30_000);
  await tab('all.view.tsx');
  await drawing(frames, 'later: 0', 20_000);
  put('data/tasks/plant-tree.task.md', t => t.replace(/status: .*/, 'status: later'));   // a change in the other folder
  await drawing(frames, 'later: 1');
  fs.writeFileSync(all, view('..'));
  assert.match(await text(await drawing(frames, 'is outside the open')), /is outside the open folders records, second/);
});
test('VS Code gets the keys that a person presses in a view, not those that the view makes, and the focus comes back', async () => {
  const at = path.join(folder, 'second/keys.view.tsx'), env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VSCODE_|ELECTRON_)/.test(k)));
  const P = `{ key: 'p', code: 'KeyP', keyCode: 80, metaKey: true, ctrlKey: true, bubbles: true }`;
  fs.writeFileSync(at, `import { defineView } from '@openview/react';\nexport default defineView({ title: 'Keys' }, function Keys() { return <main><input defaultValue="one" onKeyDown={e => { if (e.key === 'j') e.preventDefault(); }} /><button onClick={() => { for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, ${P} as any)); const c = new MessageChannel(); parent.postMessage({ openview: 1, is: 'keys' }, '*', [c.port2]); c.port1.postMessage({ type: 'keydown', ...${P} }); }}>press</button></main>; });`);
  spawn(VSCODE, [`--user-data-dir=${path.join(folder, 'u')}`, `--extensions-dir=${path.join(folder, 'x')}`, '--reuse-window', at], { env, stdio: 'ignore' });
  await tab('keys.view.tsx');
  const f = await drawing(frames, 'press', 20_000), field = () => f.$eval('input', e => e.value), main = process.platform === 'darwin' ? 'Meta' : 'Control';
  const press = async (...keys: any[]) => { for (const k of keys) await window.keyboard.down(k); for (const k of keys.reverse()) await window.keyboard.up(k); };
  const asks = () => window.evaluate(() => { const q = document.querySelector<HTMLElement>('.quick-input-widget'); return !!q && q.style.display !== 'none'; });
  const side = () => window.evaluate(() => document.querySelector('.part.sidebar')!.getBoundingClientRect().width > 0), before = await side();
  await f.click('button'); await wait(500);
  assert.equal(await asks(), false, 'a key that the view makes');
  await f.click('input');
  await press(main, 'KeyP'); await until('the list of files', asks, 3000);
  await window.keyboard.press('Escape');
  await until('the focus in the field', () => f.evaluate(() => document.hasFocus() && document.activeElement!.tagName === 'INPUT'), 3000);
  await press(main, 'KeyJ'); await press(main, 'KeyB'); await until('the side bar', async () => (await side()) !== before, 3000);
  await f.click('input');
  await press(main, 'KeyA'); await window.keyboard.type('two'); await until('all selected, then typed', async () => (await field()) === 'two', 3000);
  await press(main, 'KeyZ'); await until('undo', async () => (await field()) !== 'two', 3000);
  await press(main, 'KeyB'); await until('the side bar again', async () => (await side()) === before, 3000);
});
