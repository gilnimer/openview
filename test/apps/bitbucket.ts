// A private repository on Bitbucket: each answer needs the sign-in of the browser. A small one comes as one download, a large
// one file by file.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ROOT } from './example.ts';
import { COMMIT, onTheWeb, type Answer, type Site } from './web.ts';

const NAMES = ['main', 'feature/x', 'feature/xy', 'v1'], PAGE = 3, built = path.join(ROOT, 'apps/chrome/dist');
export function bitbucket(large: boolean) {
  let busy = false;
  const given: [at: string, code: number][] = [];
  const answer: Site['answer'] = ({ url, at, cookie }, { entries, file, packed }): Answer => {
    if (at === '/sign-in' || at === '/sign-out') return { code: 200, body: 'done', headers: { 'set-cookie': `session=1; Secure; HttpOnly; SameSite=Lax; Path=/${at === '/sign-out' ? '; Max-Age=0' : ''}` } };
    const none = { code: 404, body: { type: 'error' } }, api = /^\/!api\/2\.0\/repositories\/office\/move\/(refs|src\/(1{40})\/(.*))$/.exec(at);
    if (busy && at.startsWith('/!api')) return { code: 429, body: '' };
    if (!cookie.includes('session=1')) return at.startsWith('/!api') ? none : { code: 200, body: 'Sign in' };
    if (at === `/office/move/get/${COMMIT}.tar.gz`) return large ? { code: 200, body: 'the first bytes', headers: { 'content-length': '20000001' } } : { code: 200, body: packed(), headers: { 'content-length': String(packed().length), 'cache-control': 'no-store', 'content-type': 'application/x-tar-gz; charset=utf-8' } };
    if (api?.[1] === 'refs') { const asks = [...url.searchParams.get('q')!.matchAll(/name="([^"]+)"/g)].map(m => m[1]); return { code: 200, body: { values: NAMES.filter(n => asks.includes(n)).map(name => ({ name, target: { hash: COMMIT } })) } }; }
    if (api) {
      const below = entries.filter(e => e.type !== 'folder' && e.path.startsWith(api[3])), page = Number(url.searchParams.get('page') ?? 0), next = new URL(url);
      assert.equal(url.searchParams.get('q'), 'type="commit_file"');
      next.searchParams.set('page', String(page + 1));
      if (!below.length) return none;
      return { code: 200, body: { values: below.slice(page * PAGE, (page + 1) * PAGE).map(e => ({ path: e.path, attributes: e.type === 'link' ? ['link'] : [] })), ...(below.length > (page + 1) * PAGE ? { next: next.href } : {}) }, headers: { 'cache-control': 'max-age=900' } };
    }
    const version = [COMMIT, ...NAMES].find(v => at.startsWith(`/office/move/raw/${v}/`)), got = version && file(at.slice(`/office/move/raw/${version}/`.length));
    return { code: got ? 200 : 404, body: got || 'Not found', headers: { 'cache-control': 's-maxage=900, max-age=900', 'x-frame-options': 'SAMEORIGIN', 'content-security-policy': "default-src 'self' 'unsafe-inline' data: blob: *; object-src 'none'; frame-ancestors 'self'" } };
  };
  const { open, says, RAW } = onTheWeb({
    name: 'Bitbucket', hosts: ['bitbucket.org'], raw: 'https://bitbucket.org/office/move/raw', path: '/office/move/raw', versions: ['main', 'feature/x', 'v1', COMMIT], signIn: 'https://bitbucket.org/sign-in',
    // no program can press "Allow" in the question of Chrome, so here the site is allowed from the start
    extension(scratch) {
      const to = path.join(scratch, 'extension'), at = path.join(to, 'manifest.json');
      fs.cpSync(built, to, { recursive: true });
      const { optional_host_permissions, host_permissions, ...rest } = JSON.parse(fs.readFileSync(at, 'utf8'));
      fs.writeFileSync(at, JSON.stringify({ ...rest, host_permissions: [...host_permissions, ...optional_host_permissions] }));
      return to;
    },
    answer(q, repository) { const a = answer(q, repository); given.push([q.at, a.code]); return a; },
  });

  test('the address that Bitbucket itself gives, with ?at=, draws too', async () => {
    const p = await open(`https://bitbucket.org/office/move/raw/${COMMIT}/views/listed.view.tsx?at=main`);
    await p.waitForFunction(() => document.title === 'Listed', { timeout: 8000 });
  });
  test('it says when there is no branch, too many questions, or no sign-in', async () => {
    await says(await open('https://bitbucket.org/office/move/raw/nope/a.view.tsx'), /office\/move has no branch or tag for nope\/a\.view\.tsx/);
    busy = true;
    await says(await open(RAW + 'views/board.view.tsx'), /Bitbucket takes no more questions for now/);
    busy = false;
    await (await open('https://bitbucket.org/sign-out')).close();
    await says(await open('https://bitbucket.org/office/move/raw/v1/a.view.tsx'), /Bitbucket shows you no repository office\/move\. If it is private, sign in/);
  });
  test(large ? 'a large repository comes file by file, and no file is asked for that is not there' : 'a small repository was downloaded once, for all the views before', () => {
    const of = (what: RegExp) => given.filter(([at]) => what.test(at)), files = of(/\/raw\/1{40}\//), lists = of(/\/src\//), downloads = of(/\/get\//);
    if (large) { assert.ok(files.length && lists.length); assert.deepEqual(files.filter(([, code]) => code === 404), []); }
    else { assert.equal(downloads.length, 1); assert.equal(lists.length, 0); }
  });
}
