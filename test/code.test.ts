import assert from 'node:assert/strict';
import test from 'node:test';
import { code } from '../packages/code/src/reader.ts';
import type { Rows } from '../packages/engine/src/types.ts';
import { contextWith } from './context.ts';

const FILES: Record<string, string> = {
  '/app/src/api.ts': "import { Router } from 'express';\nconst router = Router();\nrouter.get('/health', (_, r) => r.send('ok'));\nrouter.post(\n  `/orders`, save);\ncache.get('/not-a-route');\nconst routes = { 'DELETE /orders/:id': remove };\n",
  '/app/src/call.tsx': "@service\nexport class Call { constructor(@inject('x') private x: X) {} at: string = 'https://ada:hunter2@API.example.com:8443/v1?key=hunter3'; }\nexport const Link = () => <a href=\"http://www.example.com\">x</a>;\n",
  '/app/src/call.test.ts': 'export {};', '/app/dist/api.js': "router.get('/built', x);", '/app/src/bad.ts': 'const = ;', '/app/readme.md': 'text',
};
const read = (...args: any[]) => code.read.code(contextWith(FILES), ...args) as Promise<Rows>;

test('each file with code is a row, and what a build made is not', async () => {
  assert.deepEqual((await read('../app', 'files')).rows, [{ file: '/app/src/api.ts', lines: 8, test: false }, { file: '/app/src/bad.ts', lines: 1, test: false }, { file: '/app/src/call.test.ts', lines: 1, test: true }, { file: '/app/src/call.tsx', lines: 4, test: false }]);
});
test('a route is a call with a path and a handler, or a key', async () => {
  assert.deepEqual((await read('../app', 'routes')).rows, [{ file: '/app/src/api.ts', line: 3, method: 'GET', path: '/health' }, { file: '/app/src/api.ts', line: 4, method: 'POST', path: '/orders' }, { file: '/app/src/api.ts', line: 7, method: 'DELETE', path: '/orders/:id' }]);
});
test('a list of folders is one table', async () => { assert.equal((await read(['../app/src', '../app/dist'], 'routes')).rows.length, 4); });
test('an address has its host, and nothing that can be a secret', async () => {
  assert.deepEqual((await read('../app', 'urls')).rows, [{ file: '/app/src/call.tsx', line: 2, url: 'https://API.example.com:8443/v1', host: 'api.example.com' }, { file: '/app/src/call.tsx', line: 3, url: 'http://www.example.com', host: 'www.example.com' }]);
});
test('a file that is not code is named, and a table and a folder that are not there are errors', async () => {
  assert.deepEqual((await read('../app', 'files')).gaps.map(g => g.file), ['/app/src/bad.ts']);
  await assert.rejects(read('../app', 'classes'), /has no table classes\. It has: files, routes, urls/);
  await assert.rejects(read('../none', 'files'), /There is no folder \/none/);
});
