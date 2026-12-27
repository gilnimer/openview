// Runs one part of the engine in a real browser page, without a view.
import path from 'node:path';
import * as esbuild from 'esbuild';
import type { Page } from 'puppeteer-core';

/** Puts the database on the page as `database`. The page must come from the page server, which has its files. */
export async function withDatabase(page: Page) {
  const b = await esbuild.build({ entryPoints: [path.join(import.meta.dirname, '../packages/engine/src/database.ts')], bundle: true, write: false, format: 'iife', globalName: 'made', target: 'es2022' });
  await page.evaluate(b.outputFiles[0].text + `;(async () => {
    const bytes = async u => new Uint8Array(await (await fetch(u)).arrayBuffer());
    const [worker, wasm, json] = await Promise.all([fetch('/worker.js').then(r => r.text()), bytes('/duckdb.wasm'), bytes('/json.wasm')]);
    const parts = {}; for (const p of ['avro', 'excel', 'parquet', 'sqlite_scanner', 'yaml']) parts[p] = await bytes('/' + p + '.wasm');
    globalThis.database = await made.startDatabase({ worker, wasm, json, parts });
  })()`);
}
