// What is the same in every software: a copy of the example, and what its board shows.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Frame } from 'puppeteer-core';
import { records } from '../records.ts';

export const ROOT = path.join(import.meta.dirname, '../..');
export function example() {
  const r = records(), { folder, root: tasks } = r;
  fs.writeFileSync(path.join(folder, 'outside.md'), '---\ntitle: outside\n---\n');
  fs.writeFileSync(path.join(tasks, 'views/out.view.tsx'), `import { defineView, sql, useQuery } from '@openview/react';\nimport { markdown } from '@openview/markdown';\nexport default defineView({ title: 'Out', readers: { files: markdown('../..') } }, function Out() { const q = useQuery(sql\`SELECT file FROM files\`); return <pre>{q.error ?? JSON.stringify(q.rows)}</pre>; });`);
  const put = (file: string, change: (text: string) => string) => { const f = path.join(tasks, file); fs.writeFileSync(f, change(fs.readFileSync(f, 'utf8'))); };
  return { r, folder, tasks, put, remove: r.remove };
}
/** All that the board shows: the same in every software. */
const BOARD = `Office move Everyone Dana Levin Lea Fischer Omar Haddad
to-do 3 Tell the suppliers the new address Lea Fischer · 2027-01-05 Move the two servers Omar Haddad · 2027-01-12 Buy a tree for the entrance Dana Levin · no due date
doing 2 Order twelve desks Dana Levin · 2026-12-22 Set up the network Omar Haddad · 2027-01-08
done 2 Sign the lease Lea Fischer · 2026-11-30 Choose a moving company Dana Levin · 2026-12-10`.replace(/\n/g, ' ');
export const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
export async function until<T>(what: string, f: () => Promise<T | null | undefined | false>, ms = 15_000): Promise<T> {
  for (const end = Date.now() + ms; Date.now() < end; await wait(100)) { const v = await f().catch(() => null); if (v) return v; }
  throw new Error(`waited ${ms / 1000} s for ${what}`);
}
/** The closed frame of a view, among all the frames of a program. */
export const drawing = (frames: () => Frame[], has: string, ms = 8000) => until(`a view with "${has}"`, async () => {
  for (const f of frames()) if (await f.evaluate(h => typeof (globalThis as any).openview?.load === 'function' && document.body.innerText.replace(/\s+/g, ' ').toLowerCase().includes(h.toLowerCase()), has).catch(() => false)) return f;
}, ms).catch(async e => { throw new Error(`${e.message}. The frames say:\n${(await Promise.all(frames().map(async f => `${f.url().slice(0, 60)}: ${await f.evaluate(() => document.body.innerText.slice(0, 300)).catch(String)}`))).join('\n')}`); });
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
}
