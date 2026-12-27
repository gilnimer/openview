// The Chrome extension on a site with repositories. The sites are on this computer, and give the answers and the headers of the real ones.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test, { after, before, beforeEach } from 'node:test';
import type { Browser, Page } from 'puppeteer-core';
import { launch, outer } from './chromium.ts';
import { drawing, example, media, sameBoard, text, until } from './example.ts';

export const COMMIT = '1'.repeat(40);
export type Answer = { code: number; body: string | Buffer | object; headers?: Record<string, string> };
export type Entry = { path: string; type: 'file' | 'folder' | 'link' };
export type Site = {
  name: string; hosts: string[];
  /** the raw address of the repository, and the start of the paths in it */
  raw: string; path: string;
  /** each way to write a version in an address; the first is the usual one */
  versions: string[];
  answer(q: { url: URL; at: string; cookie: string }, repository: { entries: Entry[]; file(p: string): Buffer | null; /** as git packs it */ packed(): Buffer }): Answer;
  /** a folder with the extension, when it is not the one that was built */
  extension?(scratch: string): string;
  /** the page that signs a person in */
  signIn?: string;
};

export function onTheWeb(site: Site) {
  const { tasks, folder, remove } = example(), asked: string[] = [], root = `${site.path}/${site.versions[0]}`, RAW = `${site.raw}/${site.versions[0]}/`;
  let browser: Browser, server: https.Server;
  const walk = (dir: string): Entry[] => fs.readdirSync(path.join(tasks, dir), { withFileTypes: true }).flatMap(e => {
    const at = path.posix.join(dir, e.name);
    return e.isSymbolicLink() ? [{ path: at, type: 'link' as const }] : e.isDirectory() ? [{ path: at, type: 'folder' as const }, ...walk(at)] : [{ path: at, type: 'file' as const }];
  });
  before(async () => {
    fs.symlinkSync('sign-lease.task.md', path.join(tasks, 'data/tasks/link.task.md'));
    fs.mkdirSync(path.join(tasks, 'listed/node_modules'), { recursive: true });
    for (const f of ['seen one #1.txt', '.hidden', 'node_modules/x.txt']) fs.writeFileSync(path.join(tasks, 'listed', f), '');
    fs.writeFileSync(path.join(tasks, 'views/listed.view.tsx'), `import { defineView, sql, useQuery } from '@openview/react';\nimport { files } from '@openview/files';\nexport default defineView({ title: 'Listed', readers: { f: files('../listed') } }, function Listed() { const q = useQuery(sql\`SELECT file FROM f\`); return <main>Listed: {q.error ?? q.rows.map(r => r.file).join(', ')}.</main>; });`);
    const key = path.join(folder, 'key.pem'), cert = path.join(folder, 'cert.pem'), entries = walk('');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-keyout', key, '-out', cert], { stdio: 'ignore' });
    const file = (p: string) => { const f = path.join(tasks, p); return fs.existsSync(f) && fs.statSync(f).isFile() ? fs.readFileSync(f) : null; };
    const copy = path.join(folder, 'copy'), git = (...a: string[]) => execFileSync('git', ['-C', copy, '-c', 'user.name=a', '-c', 'user.email=a@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] });
    let archive: Buffer | undefined;
    const packed = () => archive ??= (fs.cpSync(tasks, copy, { recursive: true, verbatimSymlinks: true }), git('init', '-q'), git('add', '-A', '-f'), git('commit', '-q', '-m', 'all'), git('archive', '--format=tar.gz', '--prefix=office-move-1/', 'HEAD'));
    server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (q, r) => {
      const url = new URL(q.url!, `https://${q.headers.host}`), at = decodeURIComponent(url.pathname);
      asked.push(url.host + at);
      const { code, body, headers } = site.answer({ url, at, cookie: q.headers.cookie ?? '' }, { entries, file, packed }), json = typeof body === 'object' && !Buffer.isBuffer(body);
      r.writeHead(code, { 'content-type': json ? 'application/json' : 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff', ...headers });
      r.end(json ? JSON.stringify(body) : body);
    });
    await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok));
    const { port } = server.address() as AddressInfo;
    browser = await launch(path.join(folder, 'browser'), ['--ignore-certificate-errors', `--host-resolver-rules=${site.hosts.map(h => `MAP ${h} 127.0.0.1:${port}`).join(', ')}`], site.extension?.(folder));
    if (site.signIn) await (await open(site.signIn)).close();
  });
  after(async () => { await browser?.close(); server?.close(); server?.closeAllConnections(); remove(); });
  beforeEach(() => { asked.length = 0; });

  async function open(address: string): Promise<Page> {
    const p = await browser.newPage(); await p.bringToFront(); await p.setViewport({ width: 1280, height: 800 });
    await p.goto(address);
    return p;
  }
  /** The page of the extension says this, in place of a drawing. */
  const says = async (p: Page, what: RegExp) => { const v = await outer(p); await until(`"${what}"`, () => v.$eval('#ask', (e, w) => !(e as HTMLElement).hidden && new RegExp(w).test(e.textContent!), what.source)); return v; };
  const board = async (p: Page) => { const f = await drawing(() => p.frames(), 'done 2'); await sameBoard(f); return f; };

  test('a raw address draws the board with no question, opens a task, and goes back', async () => {
    const p = await open(RAW + 'views/board.view.tsx'), f = await board(p), v = await outer(p);
    assert.equal(p.url(), RAW + 'views/board.view.tsx');
    await until('the title', async () => (await p.title()) === 'Office move');
    assert.equal(await v.$eval('#folder', e => getComputedStyle(e).display), 'none');
    await f.select('select', `${root}/data/people/omar.person.md`);
    await until('the filter', async () => (await f.$$('[data-slot=card] button')).length === 2);
    await f.click('[data-slot=card] button');
    await drawing(() => p.frames(), 'to-do omar 2027');
    assert.equal(p.url(), `${RAW}views/task.view.tsx#file=${root}/data/tasks/move-servers.task.md`);
    await p.reload();
    await drawing(() => p.frames(), 'to-do omar 2027');
    await p.goBack();
    await board(p);
    assert.deepEqual(asked.filter(a => !a.includes('/office/move/') && !a.endsWith('/favicon.ico')), []);
  });
  test('each way to write a version: a branch with a / in its name, a tag, a commit', async () => {
    for (const v of site.versions.slice(1)) { const p = await open(`${site.raw}/${v}/views/board.view.tsx`); await board(p); await p.close(); }
  });
  test('a picture shows, a film plays, and each format gives its rows', async () => {
    const p = await open(RAW + 'views/media.view.tsx');
    await media(() => p.frames(), 'chrome');
  });
  test('a folder lists its files as on a computer, without hidden ones', async () => {
    const p = await open(RAW + 'views/listed.view.tsx');
    assert.equal(await text(await drawing(() => p.frames(), 'seen one')), `Listed: ${root}/listed/seen one #1.txt.`);
  });
  test('nothing outside the repository is read', async () => {
    const p = await open(RAW + 'views/out.view.tsx');
    assert.ok((await text(await drawing(() => p.frames(), 'outside'))).includes(`is outside ${root}, the folder that this view may read`));
  });
  test('a view cannot change records, and says why', async () => {
    const p = await open(RAW + 'views/tasks.view.tsx'), f = await drawing(() => p.frames(), 'Buy a tree');
    await until('the reason', async () => (await text(f)).includes(`These files are on ${site.name}, and a view only reads them there`));
    assert.equal(await f.$('select[aria-label^="Status of"]:not(:disabled)'), null);
  });
  test('the code is one click away', async () => {
    const p = await open(RAW + 'views/board.view.tsx'), v = await outer(p);
    await drawing(() => p.frames(), 'done');
    await v.click('#code');
    assert.ok(await until('the code', () => p.evaluate(() => document.querySelector('iframe')!.style.display === 'none' && document.body.innerText.includes('defineView'))));
  });
  return { open, says, board, asked, RAW };
}
