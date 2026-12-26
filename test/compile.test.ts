import assert from 'node:assert/strict';
import test from 'node:test';
import { compile } from '../packages/engine/src/compile.ts';
import type { Framework, Reader, Writer } from '../packages/engine/src/types.ts';

const react: Framework = { name: '@openview/react', modules: ['@openview/react', 'react', 'react/jsx-runtime'], jsx: 'react', script: '' };
const markdown: Reader = { name: '@openview/markdown', read: { markdown: async () => ({ columns: [], rows: [], gaps: [] }) } };
const records: Writer = { name: '@openview/dreamteamer', write: { dreamteamer: () => ({ ready: async () => {}, mutate: async () => {} }) } };
const HEAD = `import { defineView } from '@openview/react';\nimport { markdown } from '@openview/markdown';\n`;
const make = (text: string, more: Record<string, string> = {}, writers = [records]) => { const files: Record<string, string> = { '/views/a.view.tsx': text, ...more }; return compile('/views/a.view.tsx', { read: async p => files[p] ?? null, bytes: async () => null, list: async () => null }, [markdown], writers, [react]); };

test('what a view needs is read without running it', async () => {
  const c = await make(HEAD + `import B from './b.view';\nexport default defineView({ title: 'A', readers: { t: markdown('../t', { body: true }) }, needs: { id: 'an id' } }, () => <B />);`,
    { '/views/b.view.tsx': HEAD + `export default defineView({ title: 'B', readers: { u: markdown('../u') } }, () => null);` });
  assert.deepEqual([...c.views.keys()], ['/views/a.view.tsx', '/views/b.view.tsx']);
  assert.deepEqual(c.views.get('/views/a.view.tsx'), { title: 'A', needs: { id: 'an id' }, writers: {}, readers: { t: { reader: '@openview/markdown', call: 'markdown', args: ['../t', { body: true }] } } });
});
const WRITE = `import { dreamteamer } from '@openview/dreamteamer';\n`;
test('a view with a writer opens also where the writer is not there', async () => {
  for (const writers of [[records], []]) {
    const c = await make(HEAD + WRITE + `export default defineView({ title: 'A', writers: { t: dreamteamer('../t') } }, () => null);`, {}, writers);
    assert.deepEqual(c.views.get('/views/a.view.tsx')!.writers, { t: { writer: '@openview/dreamteamer', call: 'dreamteamer', args: ['../t'] } });
    assert.match(c.script, /"@openview\/dreamteamer": \{ "dreamteamer"/);
  }
});
const wrong: [string, string, RegExp][] = [
  ['a reader that is not there', `import { defineView } from '@openview/react';\nimport { pg } from '@openview/postgres';\nexport default defineView({ title: 'A', readers: { t: pg('x') } }, () => null);`, /the reader t comes from @openview\/postgres, and this software does not have it/],
  ['a function the reader does not have', `import { defineView } from '@openview/react';\nimport { rows } from '@openview/markdown';\nexport default defineView({ title: 'A', readers: { t: rows('x') } }, () => null);`, /has no rows/],
  ['a reader that is not a call', HEAD + `export default defineView({ title: 'A', readers: { t: { path: 'x' } } }, () => null);`, /reader t is a call of a function/],
  ['a reader in place of a writer', HEAD + `export default defineView({ title: 'A', writers: { t: markdown('../t') } }, () => null);`, /the writer t comes from @openview\/markdown, which only reads/],
  ['a writer in place of a reader', HEAD + WRITE + `export default defineView({ title: 'A', readers: { t: dreamteamer('../t') } }, () => null);`, /the reader t comes from @openview\/dreamteamer, and this software does not have it/],
  ['a function the writer does not have', HEAD + `import { sql } from '@openview/dreamteamer';\nexport default defineView({ title: 'A', writers: { t: sql('../t') } }, () => null);`, /has no sql. It has: dreamteamer/],
  ['the old name of readers', HEAD + `export default defineView({ title: 'A', sources: { t: markdown('../t') } }, () => null);`, /has no sources. It has: title, readers, writers, needs/],
  ['a value that must be run', HEAD + `const f = '../t';\nexport default defineView({ title: 'A', readers: { t: markdown(f) } }, () => null);`, /written out in full/],
  ['a key that is not there', HEAD + `export default defineView({ title: 'A', writes: ['t'] }, () => null);`, /has no writes/],
  ['a package', HEAD + `import _ from 'lodash';\nexport default defineView({ title: 'A' }, () => _.x);`, /imports lodash/],
  ['a file that is not there', HEAD + `import X from './x';\nexport default defineView({ title: 'A' }, () => <X />);`, /there is no file \.\/x/],
];
for (const [name, text, says] of wrong) test(`refused: ${name}`, () => assert.rejects(make(text), says));
