// What is the same in every software: a copy of the example, and what its board shows.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Frame } from 'puppeteer-core';
import { GITOPS } from '../gitops.ts';
import { records } from '../records.ts';

/** a picture of 1 × 1, and a red film of one second, 16 × 16. It is an MP4: VS Code itself cannot play WebM */
const DOT = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', RED = 'AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAN3bW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAA+gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAqJ0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAA+gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAPoAAAQAAABAAAAAAIabWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAAKABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABxW1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAYVzdGJsAAAAwXN0c2QAAAAAAAAAAQAAALFhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABFExhdmM2My4xLjEwMiBsaWJ4MjY0AAAAAAAAAAAAAAAAGP//AAAAN2F2Y0MBZAAK/+EAGWdkAAqscgRewEQAAAMABAAAAwAoPEiWEYABAAdo6EODksiw/fj4AAAAABBwYXNwAAAAAQAAAAEAAAAUYnRydAAAAAAAABfwAAAAAAAAABhzdHRzAAAAAAAAAAEAAAAFAAAIAAAAABRzdHNzAAAAAAAAAAEAAAABAAAAOGN0dHMAAAAAAAAABQAAAAEAABAAAAAAAQAAKAAAAAABAAAQAAAAAAEAAAAAAAAAAQAACAAAAAAcc3RzYwAAAAAAAAABAAAAAQAAAAUAAAABAAAAKHN0c3oAAAAAAAAAAAAAAAUAAALKAAAADQAAAA0AAAANAAAADQAAABRzdGNvAAAAAAAAAAEAAAOnAAAAYXVkdGEAAABZbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAbWRpcmFwcGwAAAAAAAAAAAAAAAAsaWxzdAAAACSpdG9vAAAAHGRhdGEAAAABAAAAAExhdmY2My4xLjEwMgAAAAhmcmVlAAADBm1kYXQAAAKvBgX//6vcRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY1IHIzMjIyIGIzNTYwNWEgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDI1IC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MSByZWY9MTYgZGVibG9jaz0xOjA6MCBhbmFseXNlPTB4MzoweDEzMyBtZT11bWggc3VibWU9MTAgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0yNCBjaHJvbWFfbWU9MSB0cmVsbGlzPTIgOHg4ZGN0PTEgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz0xIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9OCBiX3B5cmFtaWQ9MiBiX2FkYXB0PTIgYl9iaWFzPTAgZGlyZWN0PTMgd2VpZ2h0Yj0xIG9wZW5fZ29wPTAgd2VpZ2h0cD0yIGtleWludD0yNTAga2V5aW50X21pbj01IHNjZW5lY3V0PTQwIGludHJhX3JlZnJlc2g9MCByY19sb29rYWhlYWQ9NjAgcmM9Y3JmIG1idHJlZT0xIGNyZj00MC4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCBpcF9yYXRpbz0xLjQwIGFxPTE6MS4wMACAAAAAE2WIgQACX/47s8CkvCE3RWzNQVEAAAAJQZoIjYh//5yAAAAACUGeEEcQQ//ggQAAAAkBnhgmiH//4oAAAAAJAZ4YbUh//+KB';
const FORMATS = ['avro', 'code', 'csv', 'json', 'k8s', 'parquet', 'sqlite', 'tf', 'txt', 'xlsx', 'yaml'];
export const ROOT = path.join(import.meta.dirname, '../..');
export function example() {
  const r = records(), { folder, root: tasks } = r;
  fs.writeFileSync(path.join(folder, 'outside.md'), '---\ntitle: outside\n---\n');
  fs.writeFileSync(path.join(tasks, 'views/out.view.tsx'), `import { defineView, sql, useQuery } from '@openview/react';\nimport { markdown } from '@openview/markdown';\nexport default defineView({ title: 'Out', readers: { files: markdown('../..') } }, function Out() { const q = useQuery(sql\`SELECT file FROM files\`); return <pre>{q.error ?? JSON.stringify(q.rows)}</pre>; });`);
  fs.mkdirSync(path.join(tasks, 'data/media'));
  fs.writeFileSync(path.join(tasks, 'data/media/dot.png'), Buffer.from(DOT, 'base64'));
  fs.writeFileSync(path.join(tasks, 'data/media/red.mp4'), Buffer.from(RED, 'base64'));
  // each format that DuckDB reads, Terraform, Kubernetes and code
  for (const [f, t] of Object.entries(GITOPS)) { const to = path.join(tasks, 'gitops', f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, t); }
  fs.cpSync(path.join(ROOT, 'test/formats'), path.join(tasks, 'formats'), { recursive: true });
  fs.writeFileSync(path.join(tasks, 'formats/api.ts'), `router.get('/health', (_: unknown, r: any) => r.send('ok'));\n`);
  fs.writeFileSync(path.join(tasks, 'formats/main.tf'), 'resource "aws_vpc" "main" {}\n');
  fs.writeFileSync(path.join(tasks, 'views/media.view.tsx'), `import { defineView, host, sql, useFile, useQuery } from '@openview/react';\nimport { files } from '@openview/files';\nimport { read_avro, read_csv, read_json, read_parquet, read_text, read_xlsx, read_yaml, sqlite_scan } from '@openview/duckdb';\nimport { code } from '@openview/code';\nimport { kubernetes } from '@openview/kubernetes';\nimport { terraform } from '@openview/terraform';\nexport default defineView({ title: 'Media', readers: { media: files('../data/media'), avro: read_avro('../formats/a.avro'), code: code('../formats', 'routes'), csv: read_csv('../formats/a.csv'), json: read_json('../formats/a.json'), parquet: read_parquet('../formats/a.parquet'), sqlite: sqlite_scan('../formats/a.sqlite', 'people'), txt: read_text('../formats/a.txt'), xlsx: read_xlsx('../formats/a.xlsx'), yaml: read_yaml('../formats/a.yaml'), k8s: kubernetes('../gitops', 'workloads', { clusters: { prod: 'clusters/prod' } }), tf: terraform('../formats', 'resources') } }, function Media() { const all = useQuery(sql\`${FORMATS.map(f => `SELECT '${f}' AS f, count(*)::INTEGER AS n FROM ${f}`).join(' UNION ALL ')} ORDER BY f\`); const [dot, red] = useQuery(sql\`SELECT file FROM media ORDER BY name\`).rows, a = useFile(dot?.file), b = useFile(red?.file); return <main><p>Dot and film</p><i>{host()}</i><b>{all.error ?? all.rows.map(r => r.f + ' ' + r.n).join(', ')}</b>{a.url && <img src={a.url} />}{b.url && <video src={b.url} muted autoPlay />}</main>; });`);
  fs.writeFileSync(path.join(tasks, 'views/pages.view.tsx'), `import { defineView, open } from '@openview/react';\nimport Self from './pages.view';\nexport default defineView({ title: 'Pages' }, function Pages({ page = 'one' }: { page?: string }) { return <main><p>Page {page}.</p><button onClick={() => open(Self, { page: page === 'one' ? 'two' : 'three' })}>go</button></main>; });`);
  const put = (file: string, change: (text: string) => string) => { const f = path.join(tasks, file); fs.writeFileSync(f, change(fs.readFileSync(f, 'utf8'))); };
  return { r, folder, tasks, put, remove: r.remove };
}
/** All that the board shows: the same in every software. */
const BOARD = `Office move Each card is a Markdown file. Everyone Dana Levin Lea Fischer Omar Haddad
to-do 3 Tell the suppliers the new address LF Lea Fischer 2027-01-05 Move the two servers OH Omar Haddad 2027-01-12 Buy a tree for the entrance DL Dana Levin no due date
doing 2 Order twelve desks DL Dana Levin 2026-12-22 Set up the network OH Omar Haddad 2027-01-08
done 2 Sign the lease LF Lea Fischer 2026-11-30 Choose a moving company DL Dana Levin 2026-12-10`.replace(/\n/g, ' ');
export const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
export async function until<T>(what: string, f: () => Promise<T | null | undefined | false>, ms = 15_000): Promise<T> {
  for (const end = Date.now() + ms; Date.now() < end; await wait(100)) { const v = await f().catch(() => null); if (v) return v; }
  throw new Error(`waited ${ms / 1000} s for ${what}`);
}
/** The closed frame of a view, among all the frames of a program. */
export const drawing = (frames: () => Frame[], has: string, ms = 8000) => until(`a view with "${has}"`, async () => {
  for (const f of frames()) if (await f.evaluate(h => typeof (globalThis as any).openview?.load === 'function' && document.body.innerText.replace(/\s+/g, ' ').toLowerCase().includes(h.toLowerCase()), has).catch(() => false)) return f;
}, ms).catch(async e => { throw new Error(`${e.message}. The frames say:\n${(await Promise.all(frames().map(async f => `${f.url().slice(0, 60)}: ${await f.evaluate(() => document.body.innerText.slice(0, 300)).catch(String)}`))).join('\n')}`); });
/** The view of the media: the picture has its size, the film plays, and each format gives its rows. */
export async function media(frames: () => Frame[], host: string) {
  const f = await drawing(frames, 'Dot and film'), now = () => f.evaluate(() => { const i = document.querySelector('img'), v = document.querySelector('video'); return `picture ${i?.naturalWidth}, film ${v?.videoWidth} ${v && v.currentTime > 0 ? 'plays' : 'stands'} ${v?.error?.message ?? ''}`.trim(); });
  assert.equal(await f.$eval('i', e => e.textContent), host);
  await until('the formats', () => f.$eval('b', e => e.textContent), 12_000);
  assert.equal(await f.$eval('b', e => e.textContent), 'avro 2, code 1, csv 2, json 2, k8s 2, parquet 2, sqlite 2, tf 1, txt 1, xlsx 2, yaml 2');
  await until('the picture and the film', async () => (await now()) === 'picture 1, film 16 plays', 6000).catch(async () => assert.equal(await now(), 'picture 1, film 16 plays'));
}
export const text = (f: Frame) => f.evaluate(() => (document.querySelector('main') ?? document.body).innerText);
// a task becomes late as days pass: that word is left out
export const sameBoard = async (f: Frame) => assert.equal((await text(f)).replace(/\s+/g, ' ').replaceAll(', late', '').trim(), BOARD);

const PLANT = 'select[aria-label="Status of Buy a tree for the entrance"]';
/** The view of the records in any software: it opens, asks, takes No and Yes, writes, draws again, and shows a refusal. */
export async function changes(r: ReturnType<typeof records>, open: (again: boolean) => Promise<() => Frame[]>, board: () => Promise<unknown>, shot?: () => Promise<unknown>) {
  const file = 'data/tasks/plant-tree.task.md';
  fs.writeFileSync(r.at(file), r.read(file).replace(/status: .*/, 'status: to-do'));   // an earlier test can have changed it
  const before = r.all(), status = (f: Frame) => f.$eval(PLANT, e => (e as HTMLSelectElement).value);
  const view = (frames: () => Frame[]) => until('a view that can change', async () => { const f = await drawing(frames, 'Tasks of the move', 500); return (await f.$(PLANT + ':not(:disabled)')) && f; });
  const press = async (frames: () => Frame[], label: string) => until(`the button ${label}`, async () => {
    for (const f of frames()) if (await f.evaluate(l => { const b = [...document.querySelectorAll<HTMLButtonElement>('.ov-ask button')].find(b => b.textContent === l && !b.disabled); b?.click(); return !!b; }, label).catch(() => false)) return true;
  });
  const says = (frames: () => Frame[], what: RegExp) => until(`"${what}"`, async () => { for (const f of frames()) if (what.test(await f.evaluate(() => document.querySelector('.ov-refused')?.textContent ?? '').catch(() => ''))) return true; });

  let frames = await open(false), f = await view(frames);
  await f.select(PLANT, 'doing');
  await wait(800); await shot?.();
  assert.equal(r.all(), before);   // nothing is written before the answer
  await press(frames, 'No');
  await says(frames, /You did not allow this view to change tasks/);
  await until('the reason in the view', async () => /did not allow/.test(await text(f)));
  assert.equal(r.all(), before); assert.equal(await status(f), 'to-do');

  frames = await open(true); f = await view(frames);
  await f.select(PLANT, 'doing');
  await press(frames, 'Allow');
  await until('the change in the file', async () => /status: doing/.test(r.read(file)));
  await until('the change in the view', async () => (await status(f)) === 'doing');
  assert.match(r.dt('check'), /0 violations/);
  await board();   // it was open all the time, and now it shows the change too

  // the file changes, and the view still shows the old value when a person changes it: it is refused, and not asked again
  await until('a view that can change', async () => f.$(PLANT + ':not(:disabled)'));
  await f.evaluate((s, change) => { const e = document.querySelector(s) as HTMLSelectElement; (globalThis as any).late = () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(e, change); e.dispatchEvent(new Event('change', { bubbles: true })); }; }, PLANT, 'to-do');
  fs.writeFileSync(r.at(file), r.read(file).replace('status: doing', 'status: done'));
  await f.evaluate(() => (globalThis as any).late());
  await says(frames, /tasks did not change: status is "done" in the file now, and the view showed "doing"/);
  await until('the new value in the view', async () => (await status(f)) === 'done');
  assert.match(r.read(file), /status: done/);

  // a new record: the answer from before was only for changes, so it asks again. A name that is there is refused
  const add = async (title: string) => {
    await f.evaluate(t => { const e = document.querySelector<HTMLInputElement>('input[aria-label="A new task"]')!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(e, t); e.dispatchEvent(new Event('input', { bubbles: true })); }, title);
    await until('the button Add', () => f.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent === 'Add' && !b.disabled); b?.click(); return !!b; }));
  };
  const made = 'data/tasks/water-the-tree.task.md', people = r.all();
  await add('Water the tree');
  await until('the question', async () => { for (const x of frames()) if (/make new files in tasks\?/.test(await x.evaluate(() => document.querySelector('.ov-ask')?.textContent ?? '').catch(() => ''))) return true; });
  assert.equal(r.all(), people);
  await press(frames, 'Allow');
  await until('the new row', async () => (await f.$('select[aria-label="Status of Water the tree"]')));
  assert.match(r.read(made), /title: Water the tree\n[^]*status: to-do/);
  assert.equal(await f.$eval('input[aria-label="A new task"]', e => (e as HTMLInputElement).value), '');
  await add('Water the tree');
  await says(frames, /tasks did not change: tasks\/water-the-tree already exists/);
  assert.match(r.dt('check'), /0 violations/);
  fs.rmSync(r.at(made));
}
