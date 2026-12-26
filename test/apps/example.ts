// What is the same in every software: a copy of the example, and what its board shows.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Frame } from 'puppeteer-core';

export const ROOT = path.join(import.meta.dirname, '../..');
export function example() {
  const folder = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'openview-')), tasks = path.join(folder, 'tasks');
  fs.cpSync(path.join(ROOT, 'examples/tasks'), tasks, { recursive: true, filter: f => !f.includes('node_modules') });
  fs.writeFileSync(path.join(folder, 'outside.md'), '---\ntitle: outside\n---\n');
  fs.writeFileSync(path.join(tasks, 'views/out.view.tsx'), `import { defineView, sql, useQuery } from '@openview/react';\nimport { markdown } from '@openview/markdown';\nexport default defineView({ title: 'Out', sources: { files: markdown('../..') } }, function Out() { const q = useQuery(sql\`SELECT file FROM files\`); return <pre>{q.error ?? JSON.stringify(q.rows)}</pre>; });`);
  const put = (file: string, change: (text: string) => string) => { const f = path.join(tasks, file); fs.writeFileSync(f, change(fs.readFileSync(f, 'utf8'))); };
  return { folder, tasks, put, remove: () => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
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
