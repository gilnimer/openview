// The files that DuckDB reads itself, in a real browser: each format gives the same rows, and a view still reaches only what it names.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
// @ts-ignore a plain script
import { serve } from '../apps/page/serve.mjs';
import { duckdb } from '../packages/duckdb/src/reader.ts';
import type { FromDuckDB } from '../packages/engine/src/types.ts';
import { contextOf } from './context.ts';
import { withDatabase } from './in-page.ts';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', HERE = path.join(import.meta.dirname, 'formats');
let browser: Browser, server: { url: string; close(): void }, page: Page;
before(async () => {
  server = await serve(path.join(import.meta.dirname, '../examples/records'));
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  page = await browser.newPage(); await page.goto(server.url); await withDatabase(page);
});
after(async () => { await browser?.close(); server?.close(); });
const context = contextOf({
  bytes: async p => { const f = path.join(HERE, path.basename(p)); return p.startsWith('/data/') && fs.existsSync(f) ? new Uint8Array(fs.readFileSync(f)) : null; },
  list: async d => (d === '/data' ? fs.readdirSync(HERE).map(f => '/data/' + f) : null),
});
/** What a view gets for `SELECT … FROM t`, when `t` is this call. */
async function ask(sql: string, call: string, ...args: any[]) {
  const t = (await duckdb.read[call](context, ...args)) as FromDuckDB;
  return page.evaluate(async (sql, t) => {
    const files = t.files.map((f: any) => ({ file: f.file, bytes: Uint8Array.from(atob(f.bytes), c => c.charCodeAt(0)) }));
    return (globalThis as any).database.ask(sql, {}, { t: { ...t, files } });
  }, sql, { ...t, files: t.files.map(f => ({ file: f.file, bytes: Buffer.from(f.bytes).toString('base64') })) } as any) as Promise<{ columns: any[]; rows: any[] }>;
}

const PEOPLE = [{ id: 1, who: 'Ada', due: '2026-03-02', hours: 1.5 }, { id: 2, who: "O'Neil", due: null, hours: 2.25 }];
const SAME = 'SELECT id::INTEGER AS id, who, due::DATE AS due, hours::DOUBLE AS hours FROM t ORDER BY id';
for (const [name, call, ...args] of [
  ['CSV', 'read_csv', '../data/a.csv'], ['JSON', 'read_json', '../data/a.json'], ['Parquet', 'read_parquet', '../data/a.parquet'], ['Excel', 'read_xlsx', '../data/a.xlsx'],
  ['YAML', 'read_yaml', '../data/a.yaml'], ['Avro', 'read_avro', '../data/a.avro'], ['SQLite', 'sqlite_scan', '../data/a.sqlite', 'people'],
] as const) test(`${name} gives its rows`, async () => { assert.deepEqual((await ask(SAME, call, ...args)).rows, PEOPLE); });

test('a text file is a row', async () => {
  assert.deepEqual((await ask('SELECT filename, content FROM t', 'read_text', '../data/a.txt')).rows, [{ filename: '/data/a.txt', content: 'first line\nsecond line\n' }]);
});
test('several files, by a pattern, with the options of DuckDB', async () => {
  assert.deepEqual((await ask('SELECT id, filename FROM t ORDER BY id', 'read_csv', '../data/*.csv', { filename: true, types: { id: 'INTEGER' } })).rows, [{ id: 1, filename: '/data/a.csv' }, { id: 2, filename: '/data/a.csv' }, { id: 3, filename: '/data/b.csv' }]);
});
test('a file, a pattern, an option and a table that are not there are errors that name them', async () => {
  await assert.rejects(ask('SELECT * FROM t', 'read_csv', '../data/no.csv'), /There is no file \/data\/no\.csv/);
  await assert.rejects(ask('SELECT * FROM t', 'read_csv', '../data/*.tsv'), /There is no file \/data\/\*\.tsv/);
  await assert.rejects(ask('SELECT * FROM t', 'read_csv', '../data/a.csv', { colour: 'red' }), /read_csv\(\) of \/data\/a\.csv: .*colour/s);
  await assert.rejects(ask('SELECT * FROM t', 'read_csv', '../data/a.csv', { 'x=1); DROP TABLE t1; --': 1 }), /is not the name of an option/);
  await assert.rejects(ask('SELECT * FROM t', 'sqlite_scan', '../data/a.sqlite', 'nobody'), /nobody/);
});
test('a question still cannot read a file by itself', async () => {
  await assert.rejects(ask("SELECT * FROM read_csv('/data/a.csv')", 'read_text', '../data/a.txt'), /a question cannot read read_csv\(\)/);
  await assert.rejects(ask("SELECT * FROM '/data/a.csv'", 'read_text', '../data/a.txt'), /names no reader/);
});
