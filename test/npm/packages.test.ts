// The packages as npm gives them: installed in an empty project, with nothing of this repository in reach.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test, { after, before } from 'node:test';
import * as esbuild from 'esbuild';
import puppeteer from 'puppeteer-core';

const ROOT = path.join(import.meta.dirname, '../..'), NPM = path.join(ROOT, 'dist/npm');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const folder = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'openview-npm-')), at = (f: string) => path.join(folder, f);
const run = (command: string, ...args: string[]) => execFileSync(command, args, { cwd: folder, encoding: 'utf8', stdio: 'pipe' });
before(() => {
  for (const p of fs.readdirSync(NPM)) run('npm', 'pack', path.join(NPM, p));
  const packed = fs.globSync('*.tgz', { cwd: folder }).map(at);
  fs.writeFileSync(at('package.json'), '{ "private": true, "type": "module" }');
  run('npm', 'install', '--no-audit', '--no-fund', '--prefer-offline', ...packed);
  for (const d of ['data', 'views', 'parts']) fs.cpSync(path.join(ROOT, 'examples/records', d), at(d), { recursive: true });
});
after(() => fs.rmSync(folder, { recursive: true, force: true }));

test('all of them have the version of this repository', () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  for (const p of fs.readdirSync(at('node_modules/@openview'))) assert.equal(JSON.parse(fs.readFileSync(at(`node_modules/@openview/${p}/package.json`), 'utf8')).version, version);
});
test('the views of the example, and software with the engine, have their types', () => {
  fs.copyFileSync(path.join(ROOT, 'apps/page/src/page.ts'), at('page.ts'));
  fs.writeFileSync(at('all.ts'), `import '@openview/pane/inside';\nimport '@openview/pane/outside';\nimport '@openview/dreamteamer/writer';\nimport '@openview/dreamteamer/messages';\nimport '@openview/engine/compile';\nimport '@openview/engine/declare';`);
  fs.writeFileSync(at('tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'es2022', module: 'esnext', moduleResolution: 'bundler', jsx: 'react-jsx', lib: ['es2023', 'dom', 'dom.iterable'], types: [], strict: true, noEmit: true }, include: ['views', 'parts', '*.ts'] }));
  try { run(process.execPath, path.join(ROOT, 'node_modules/typescript/bin/tsc'), '-p', '.'); } catch (e: any) { assert.fail(e.stdout); }
});
test('Node can load what runs in Node, and the command starts', async () => {
  run(process.execPath, '--input-type=module', '-e', `for (const m of ['engine/compile', 'engine/declare', 'engine/address', 'react/framework', 'markdown', 'markdown/reader', 'files', 'files/reader', 'duckdb', 'duckdb/reader', 'terraform', 'terraform/reader', 'kubernetes', 'kubernetes/reader', 'code', 'code/reader', 'dreamteamer', 'dreamteamer/writer', 'dreamteamer/start', 'pane/outside']) await import('@openview/' + m);`);
  assert.throws(() => run(at('node_modules/.bin/openview-dreamteamer')), (e: any) => /setup <browser> <folder>/.test(e.stderr));
});
test('a page with the installed engine draws the board', async () => {
  fs.mkdirSync(at('site/dist'), { recursive: true });
  await esbuild.build({ entryPoints: [at('page.ts')], bundle: true, format: 'esm', outfile: at('site/dist/page.js'), logLevel: 'error' });
  for (const f of fs.readdirSync(at('node_modules/@openview/engine')).filter(f => f === 'worker.js' || f.endsWith('.wasm'))) fs.copyFileSync(at('node_modules/@openview/engine/' + f), at('site/dist/' + f));
  for (const f of ['kubernetes.js', 'kubernetes.wasm.gz']) fs.copyFileSync(at('node_modules/@openview/kubernetes/' + f), at('site/dist/' + f));
  fs.copyFileSync(path.join(ROOT, 'apps/page/src/index.html'), at('site/dist/index.html'));
  fs.copyFileSync(path.join(ROOT, 'apps/page/serve.mjs'), at('site/serve.mjs'));
  const server = await (await import(pathToFileURL(at('site/serve.mjs')).href)).serve(folder), browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  try {
    const p = await browser.newPage();
    await p.goto(server.url + '/?view=/views/board.view.tsx');
    await p.waitForFunction(() => ['drawn', 'failed'].includes(document.body.dataset.state!), { timeout: 15_000 });
    assert.equal(await p.title(), 'Office move');
  } finally { await browser.close(); server.close(); }
});
