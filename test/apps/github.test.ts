import assert from 'node:assert/strict';
import test from 'node:test';
import { COMMIT, onTheWeb, type Answer } from './web.ts';

const TAG = '2'.repeat(40), REFS = [['refs/heads/feature/xy', 'commit', COMMIT], ['refs/heads/feature/x', 'commit', COMMIT], ['refs/heads/main', 'commit', COMMIT], ['refs/tags/v1', 'tag', TAG]];
let used = false;   // no questions are left in this hour
const { open, says, board, asked, RAW } = onTheWeb({
  name: 'GitHub', hosts: ['raw.githubusercontent.com', 'api.github.com'], raw: 'https://raw.githubusercontent.com/office/move', path: '/office/move',
  versions: ['refs/heads/main', 'refs/heads/feature/x', 'refs/tags/v1', COMMIT, 'main', 'feature/x', 'v1'],
  answer({ url, at }, { entries, file }): Answer {
    if (url.host === 'api.github.com') {
      if (used) return { code: 403, body: {}, headers: { 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1798362698' } };
      const [, refs, tree] = /^\/repos\/office\/move\/git\/(?:matching-refs\/(.+)|trees\/(.+))$/.exec(at) ?? [];
      if (refs) return { code: 200, body: REFS.filter(([ref]) => ref.startsWith(`refs/${refs}`)).map(([ref, type, sha]) => ({ ref, object: { type, sha } })) };
      if ([COMMIT, TAG].includes(tree) && url.searchParams.get('recursive') === '1') return { code: 200, body: { tree: entries.map(e => ({ path: e.path, type: e.type === 'folder' ? 'tree' : 'blob', mode: e.type === 'link' ? '120000' : '100644' })), truncated: false } };
      return { code: 404, body: {} };
    }
    // a commit, or a name in full or short. The object of a tag gives no files
    const version = [COMMIT, ...REFS.flatMap(([ref]) => [ref, ref.replace(/^refs\/(heads|tags)\//, '')])].find(v => at.startsWith(`/office/move/${v}/`)), got = version && file(at.slice(`/office/move/${version}/`.length));
    return { code: got ? 200 : 404, body: got || '404: Not Found', headers: { 'cache-control': 'max-age=300', 'x-frame-options': 'deny', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } };
  },
});

test('an address with a token stays code', async () => {
  const p = await open(RAW + 'views/board.view.tsx?token=x');
  assert.equal(p.frames().length, 1);
  assert.deepEqual(asked.filter(a => a.startsWith('api')), []);
});
test('it says when GitHub shows no repository, no branch, or takes no more questions', async () => {
  await says(await open('https://raw.githubusercontent.com/office/secret/refs/heads/main/a.view.tsx'), /GitHub has no public repository office\/secret/);
  await says(await open('https://raw.githubusercontent.com/office/move/refs/heads/nope/a.view.tsx'), /office\/move has no branch or tag for nope\/a\.view\.tsx/);
  used = true;
  const p = await open('https://raw.githubusercontent.com/office/move/refs/heads/feature/xy/views/board.view.tsx'), v = await says(p, /GitHub answers 60 questions in an hour .* Try again after \d/);
  used = false;
  await v.$eval('#ask button', b => (b as HTMLElement).click());
  await board(p);
});
