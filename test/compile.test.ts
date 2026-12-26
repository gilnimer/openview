import assert from 'node:assert/strict';
import test from 'node:test';
import { compile } from '../packages/engine/src/compile.ts';
import type { Framework, Reader } from '../packages/engine/src/types.ts';

const react: Framework = { name: '@openview/react', modules: ['@openview/react', 'react', 'react/jsx-runtime'], jsx: 'react', script: '' };
const markdown: Reader = { name: '@openview/markdown', read: { markdown: async () => ({ columns: [], rows: [], gaps: [] }) } };
const HEAD = `import { defineView } from '@openview/react';\nimport { markdown } from '@openview/markdown';\n`;
const make = (text: string, more: Record<string, string> = {}) => { const files: Record<string, string> = { '/views/a.view.tsx': text, ...more }; return compile('/views/a.view.tsx', { read: async p => files[p] ?? null, list: async () => null }, [markdown], [react]); };

test('what a view needs is read without running it', async () => {
  const c = await make(HEAD + `import B from './b.view';\nexport default defineView({ title: 'A', sources: { t: markdown('../t', { body: true }) }, needs: { id: 'an id' } }, () => <B />);`,
    { '/views/b.view.tsx': HEAD + `export default defineView({ title: 'B', sources: { u: markdown('../u') } }, () => null);` });
  assert.deepEqual([...c.views.keys()], ['/views/a.view.tsx', '/views/b.view.tsx']);
  assert.deepEqual(c.views.get('/views/a.view.tsx'), { title: 'A', needs: { id: 'an id' }, sources: { t: { reader: '@openview/markdown', call: 'markdown', args: ['../t', { body: true }] } } });
});
const wrong: [string, string, RegExp][] = [
  ['a reader that is not there', `import { defineView } from '@openview/react';\nimport { pg } from '@openview/postgres';\nexport default defineView({ title: 'A', sources: { t: pg('x') } }, () => null);`, /imports @openview\/postgres, and this software does not have it/],
  ['a function the reader does not have', `import { defineView } from '@openview/react';\nimport { rows } from '@openview/markdown';\nexport default defineView({ title: 'A', sources: { t: rows('x') } }, () => null);`, /has no rows/],
  ['a source that is not a call', HEAD + `export default defineView({ title: 'A', sources: { t: { path: 'x' } } }, () => null);`, /source t is a call of a function/],
  ['a value that must be run', HEAD + `const f = '../t';\nexport default defineView({ title: 'A', sources: { t: markdown(f) } }, () => null);`, /written out in full/],
  ['a key that is not there', HEAD + `export default defineView({ title: 'A', writes: ['t'] }, () => null);`, /has no writes/],
  ['a package', HEAD + `import _ from 'lodash';\nexport default defineView({ title: 'A' }, () => _.x);`, /imports lodash/],
  ['a file that is not there', HEAD + `import X from './x';\nexport default defineView({ title: 'A' }, () => <X />);`, /there is no file \.\/x/],
];
for (const [name, text, says] of wrong) test(`refused: ${name}`, () => assert.rejects(make(text), says));
