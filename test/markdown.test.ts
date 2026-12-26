import assert from 'node:assert/strict';
import test from 'node:test';
import { markdown } from '../packages/markdown/src/reader.ts';
import { resolve } from '../packages/engine/src/paths.ts';

const from = (files: Record<string, string>) => ({
  files: { read: async (p: string) => files[p] ?? null, bytes: async () => null, list: async (d: string) => { const f = Object.keys(files).filter(x => x.startsWith(d + '/')); return f.length ? f : null; } },
  path: (w: string) => resolve('/views', w),
});
const read = (files: Record<string, string>, ...args: any[]) => markdown.read.markdown(from(files), ...args);

test('each file is a row, with its fields as they are', async () => {
  const r = await read({ '/data/a.md': '---\ntitle: One\ndue: 2026-03-02\ndays: 3\ntags: [x, y]\n---\nHello' }, '../data', { body: true });
  assert.deepEqual(r.rows, [{ file: '/data/a.md', title: 'One', due: '2026-03-02', days: 3, tags: ['x', 'y'], body: 'Hello' }]);
  assert.deepEqual(r.columns.map(c => [c.name, c.type, !!c.list]), [['file', 'text', false], ['title', 'text', false], ['due', 'date', false], ['days', 'integer', false], ['tags', 'text', true], ['body', 'text', false]]);
  assert.deepEqual(r.gaps, []);
});
test('what cannot be read is named, and the rest is still there', async () => {
  const r = await read({ '/data/a.md': '---\nn: 1\n---\n', '/data/b.md': 'no heading', '/data/c.md': '---\nn: [1\n---\n', '/data/d.md': '---\nn: 2\n---\n', '/data/e.md': '---\nn: many\n---\n' }, '../data');
  assert.deepEqual(r.rows.map(x => x.n), [1, 2, null]);
  assert.deepEqual(r.gaps.map(g => g.file), ['/data/b.md', '/data/c.md', '/data/e.md']);
});
test('5.5 among whole numbers is a number, and a time among dates is a time', async () => {
  const r = await read({ '/d/a.md': '---\nh: 1\nw: 2026-03-02\n---\n', '/d/b.md': '---\nh: 2\nw: 2026-03-03\n---\n', '/d/c.md': '---\nh: 5.5\nw: 2026-03-03T10:00:00Z\n---\n' }, '../d');
  assert.deepEqual(r.rows.map(x => x.h), [1, 2, 5.5]);
  assert.deepEqual(r.columns.map(c => c.type), ['text', 'number', 'time']);
  assert.deepEqual(r.gaps, []);
});
test('a folder that is not there, and an option that is not there, are errors', async () => {
  await assert.rejects(read({}, '../data'), /There is no folder \/data/);
  await assert.rejects(read({ '/data/a.md': '' }, '../data', { glob: '*' }), /no option glob/);
});
