// The database in a real browser: right answers, and nothing that the view did not name.
import assert from 'node:assert/strict';
import path from 'node:path';
import test, { after, before } from 'node:test';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
// @ts-ignore a plain script
import { serve } from '../apps/page/serve.mjs';
import { withDatabase } from './in-page.ts';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let browser: Browser, server: { url: string; close(): void }, page: Page;
before(async () => {
  server = await serve(path.join(import.meta.dirname, '../examples/records'));
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  page = await browser.newPage(); await page.goto(server.url); await withDatabase(page);
  await ask('SELECT * FROM secret', { secret: rows([{ name: 'word', type: 'text' }], [{ word: 'hidden' }]) });   // another view was here first
});
after(async () => { await browser?.close(); server?.close(); });
const rows = (columns: any[], r: any[]) => ({ columns, rows: r, gaps: [] });
const TASKS = rows([{ name: 'id', type: 'integer' }, { name: 'who', type: 'text' }, { name: 'due', type: 'date' }, { name: 'at', type: 'time' }, { name: 'tags', type: 'text', list: true }],
  [{ id: 1, who: "O'Neil; --", due: '2026-03-02', at: '2026-03-02T09:00:00+02:00', tags: ['a', 'b'] }, { id: 2, who: null, due: null, at: null, tags: null }]);
const ask = (sql: string, tables: any = { tasks: TASKS }, values = {}) => page.evaluate((s, v, t) => (globalThis as any).database.ask(s, v, t), sql, values, tables) as Promise<{ columns: any[]; rows: any[] }>;

test('values come back as they went in', async () => {
  const r = await ask('SELECT * FROM tasks ORDER BY id');
  assert.deepEqual(r.columns, TASKS.columns);
  assert.deepEqual(r.rows, [{ id: 1, who: "O'Neil; --", due: '2026-03-02', at: '2026-03-02 07:00:00', tags: ['a', 'b'] }, { id: 2, who: null, due: null, at: null, tags: null }]);
});
test('a value is never read as SQL', async () => {
  assert.deepEqual((await ask("SELECT id, '$v1' AS t FROM tasks WHERE who = $v1", undefined, { v1: "O'Neil; --" })).rows, [{ id: 1, t: '$v1' }]);
  assert.deepEqual((await ask('SELECT id FROM tasks WHERE who = $v1', undefined, { v1: "' OR 1=1 --" })).rows, []);
});
test('WITH, subqueries and rows made from values work', async () => {
  assert.deepEqual((await ask('WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < 3), m AS (SELECT * FROM n) SELECT count(*) AS c, (SELECT count(*) FROM Tasks) AS t FROM m, range(2)')).rows, [{ c: 6, t: 2 }]);
});
for (const [name, sql] of [
  ['a table of another view', 'SELECT * FROM t1'], ['the same, with its schema', 'SELECT * FROM main.t1'], ['the list of tables', 'SELECT * FROM duckdb_tables()'], ['the list as a view', 'SELECT * FROM duckdb_tables'],
  ['a name used outside its WITH', 'SELECT * FROM (WITH t1 AS (SELECT 1 AS a) SELECT * FROM t1) x, t1'], ['a WITH that reads its own name', 'WITH t1 AS (SELECT * FROM t1) SELECT * FROM t1'],
  ['a table named in text', "SELECT * FROM query_table('t1')"], ['a question in text', "SELECT * FROM query('SELECT * FROM t1')"], ['a file', "SELECT * FROM 'a.csv'"], ['a file by a function', "SELECT * FROM read_text('/etc/hosts')"],
  ['the end of the brackets', 'SELECT 1 AS a) x, t1 --'], ['a table inside a condition', 'SELECT 1 AS a WHERE EXISTS (SELECT 1 FROM t1)'], ['two statements', 'SELECT 1 AS a; SELECT 2 AS b'], ['a change', 'DROP TABLE t1'], ['a change after WITH', 'WITH a AS (SELECT 1) DELETE FROM t1'],
]) test(`refused: ${name}`, () => assert.rejects(ask(sql), /names no reader|cannot read|one SELECT|[Ss]yntax error/));
