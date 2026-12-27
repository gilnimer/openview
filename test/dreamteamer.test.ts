// The dreamteamer writer: the real command, the real library, on a copy of the example with records.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test, { after } from 'node:test';
import type { Message } from '../packages/dreamteamer/src/messages.ts';
import { EXTENSION, places, remove, setup } from '../packages/dreamteamer/src/setup.ts';
import { start } from '../packages/dreamteamer/src/start.ts';
import { records } from './records.ts';

const ROOT = path.join(import.meta.dirname, '..'), command = path.join(ROOT, 'packages/dreamteamer/dist/openview-dreamteamer.mjs');
const r = records(), folder = r.at('data/tasks'), file = r.at('data/tasks/plant-tree.task.md');
after(() => r.remove());
const send = (m: Message, folders = [r.root]) => start(m, { node: process.execPath, command, folders });
const mutate = (change: any, f = file) => send({ is: 'mutate', folder, file: f, change });
const create = (fields: any) => send({ is: 'create', folder, fields });

test('a change is written, with the same bytes as dreamteamer itself writes', async () => {
  const twin = records();
  try {
    await mutate({ status: { from: 'to-do', to: 'doing' }, owner: { from: 'people/dana', to: 'people/omar' } });
    twin.dt('set', 'tasks/plant-tree', '--status', 'doing', '--owner', 'people/omar');
    assert.equal(r.all(), twin.all());
    assert.match(r.read('data/tasks/plant-tree.task.md'), /status: doing\nowner: people\/omar/);
    assert.match(r.read('data/people/omar.person.md'), /plant-tree/);   // the other side of the relation
    assert.match(r.dt('check'), /0 violations/);
  } finally { twin.remove(); }
});
test('a new record is made, with the same bytes as dreamteamer itself writes, and its file is the answer', async () => {
  const twin = records(), link = path.join(r.folder, 'link');
  try {
    twin.dt('set', 'tasks/plant-tree', '--status', 'doing', '--owner', 'people/omar');   // as the test above left it
    assert.deepEqual(await create({ title: 'Clean the old office', owner: 'people/lea', due: '2027-03-01', body: 'Two rooms: “A” and B.', status: null }), { done: true, file: r.at('data/tasks/clean-the-old-office.task.md') });
    twin.dt('add', 'tasks', '--title', 'Clean the old office', '--owner', 'people/lea', '--due', '2027-03-01', '--body', 'Two rooms: “A” and B.');
    const timeless = (all: string) => all.replace(/^created: .*$/gm, 'created');   // the second can be another one
    assert.equal(timeless(r.all()), timeless(twin.all()));
    assert.match(r.read('data/tasks/clean-the-old-office.task.md'), /status: to-do/);   // what the schema gives
    assert.match(r.read('data/people/lea.person.md'), /clean-the-old-office/);   // the other side of the relation
    assert.match(r.dt('check'), /0 violations/);
    // a folder that is a link: the file has the path that the view knows
    fs.symlinkSync(r.root, link);
    assert.equal((await send({ is: 'create', folder: path.join(link, 'data/tasks'), fields: { title: 'Return the keys' } }, [link])).file, path.join(link, 'data/tasks/return-the-keys.task.md'));
  } finally { twin.remove(); fs.rmSync(link, { force: true }); }
});
test('a field is emptied and filled with null and a value', async () => {
  await mutate({ due: { from: null, to: '2027-02-01' } });
  await mutate({ due: { from: '2027-02-01', to: null } });
  assert.doesNotMatch(r.read('data/tasks/plant-tree.task.md'), /due/);
});
test('a time is the same time in another zone', async () => {
  const at = r.at('modules/default/collections/tasks.collection.yaml'), task = r.at('data/tasks/sign-lease.task.md');
  fs.writeFileSync(at, fs.readFileSync(at, 'utf8').replace("  body:", "  signed: { type: datetime, description: When. }\n  body:")); r.dt('compile');
  fs.writeFileSync(task, fs.readFileSync(task, 'utf8').replace('status:', "signed: '2026-11-30T10:00:00+02:00'\nstatus:"));
  await assert.rejects(mutate({ signed: { from: '2026-11-30 10:00:00', to: null } }, task), /signed is/);
  await mutate({ signed: { from: '2026-11-30 08:00:00', to: null } }, task);
});
const out = path.join(r.folder, 'outside.task.md');
fs.writeFileSync(out, '---\ntitle: outside\nstatus: to-do\n---\n');
const move = r.at('data/tasks/move-servers.task.md'), CHANGE = { status: { from: 'to-do', to: 'done' } };
const refused: [string, Message | any, RegExp][] = [
  ['a value that is old', { change: { status: { from: 'done', to: 'doing' } } }, /status is "to-do" in the file now, and the view showed "done"/],
  ['one old value of two', { change: { ...CHANGE, due: { from: '2020-01-01', to: null } } }, /due is "2027-01-12" in the file now/],
  ['a value that is not in the list', { change: { status: { from: 'to-do', to: 'banana' } } }, /"banana" not in enum/],
  ['a field that is not there', { change: { colour: { from: null, to: 'red' } } }, /colour/],
  ['a person who is not there', { change: { owner: { from: 'people/omar', to: 'people/nobody' } } }, /people\/nobody/],
  ['a change without from', { change: { status: { to: 'done' } } }, /status needs from and to/],
  ['an empty change', { change: {} }, /no change/],
  ['a file of another collection', { file: r.at('data/people/dana.person.md'), change: CHANGE }, /is not a record of tasks/],
  ['a file that is outside', { file: out, change: CHANGE }, /is not a record of tasks/],
  ['a file that is not there', { file: r.at('data/tasks/none.task.md'), change: CHANGE }, /there is no/],
  ['a folder that is not a collection', { folder: r.at('data'), change: CHANGE }, /is not the folder of a collection/],
  ['a field that dreamteamer writes', { folder: r.at('data/people'), file: r.at('data/people/dana.person.md'), change: { tasks: { from: null, to: ['tasks/plant-tree'] } } }, /tasks/],
  ['a message that it does not know', { is: 'rm' }, /not one that this writer knows/],
];
test('it refuses, says why, and writes nothing', async t => {
  const before = r.all();
  await Promise.all(refused.map(([name, m, says]) => t.test(name, () => assert.rejects(send({ is: 'mutate', folder, file: move, ...m }), says))));
  assert.equal(r.all(), before);
});
test('it makes no record that is wrong or is there already', async t => {
  const before = r.all(), wrong: [string, unknown, RegExp][] = [
    ['a record that is there', { title: 'Move servers' }, /tasks\/move-servers already exists/],
    ['a value that is not in the list', { title: 'New', status: 'banana' }, /"banana" not in enum/],
    ['a field that is not there', { title: 'New', colour: 'red' }, /colour/],
    ['a person who is not there', { title: 'New', owner: 'people/nobody' }, /people\/nobody/],
    ['no title', { status: 'to-do' }, /title/],
    ['no fields', {}, /no fields/], ['only empty fields', { title: '' }, /no fields/], ['a list', ['x'], /no fields/], ['nothing', undefined, /no fields/],
  ];
  await Promise.all(wrong.map(([name, fields, says]) => t.test(name, () => assert.rejects(create(fields), says))));
  await assert.rejects(send({ is: 'create', folder, fields: { title: 'New' } }, [r.at('data/people')]), /is not in a folder that this writer may change/);
  assert.equal(r.all(), before);
});
test('of many new records with one name at the same moment one is made', async () => {
  const all = await Promise.allSettled(Array.from({ length: 9 }, (_, i) => create({ title: 'Order pizza', body: `Number ${i}` }))), made = all.findIndex(a => a.status === 'fulfilled');
  assert.equal(all.filter(a => a.status === 'fulfilled').length, 1);
  for (const a of all) if (a.status === 'rejected') assert.match(a.reason.message, /othing was written|order-pizza\.task\.md\.tmp/);   // dreamteamer can also stop at the half file of another one
  assert.match(r.read('data/tasks/order-pizza.task.md'), new RegExp(`Number ${made}`));
});
test('it works only in the folders that it was started with', async () => {
  await send({ is: 'ready', folder });
  await assert.rejects(send({ is: 'ready', folder }, []), /may change: none/);
  await assert.rejects(send({ is: 'ready', folder }, [r.at('data/people')]), /is not in a folder that this writer may change/);
  await assert.rejects(send({ is: 'ready', folder }, [r.at('data')]), /is not in a dreamteamer project/);   // the project is above what was allowed
  fs.symlinkSync(r.folder, r.at('data/people/up'));
  await assert.rejects(send({ is: 'ready', folder: r.at('data/people/up') }), /is not in a folder that this writer may change/);
  fs.unlinkSync(r.at('data/people/up'));
});
test('of many changes at the same moment one is written, and the others are refused', async () => {
  const people = ['dana', 'lea', null], all = await Promise.allSettled(Array.from({ length: 9 }, (_, i) => mutate({ status: { from: 'to-do', to: i % 2 ? 'doing' : 'done' }, owner: { from: 'people/omar', to: people[i % 3] && `people/${people[i % 3]}` } }, move)));
  assert.equal(all.filter(a => a.status === 'fulfilled').length, 1);
  for (const a of all) if (a.status === 'rejected') assert.match(a.reason.message, /Nothing was written/);
  assert.match(r.dt('check'), /0 violations/);
});
test('the setup for a browser', () => {
  const home = path.join(r.folder, "ho'me"), data = path.join(home, 'browser'), project = path.join(r.folder, "it's here");
  assert.throws(() => setup('chrome', [r.root], command, home, data), /is not on this computer/);
  fs.mkdirSync(data, { recursive: true }); fs.mkdirSync(project);
  assert.throws(() => setup('chrome', [], command, home, data), /name one folder/);
  assert.throws(() => setup('chrome', ['/'], command, home, data), /holds too much/);
  assert.throws(() => setup('netscape', [project], command, home, data), /no browser netscape/);
  const [host, script] = setup('chrome', [project, r.root], command, home, data);
  const says = JSON.parse(fs.readFileSync(host, 'utf8'));
  assert.equal(says.path, script); assert.deepEqual(says.allowed_origins, [`chrome-extension://${EXTENSION}/`]);
  const text = JSON.stringify({ is: 'ready', folder }), size = Buffer.alloc(4); size.writeUInt32LE(text.length);
  assert.equal(spawnSync(script, ['chrome-extension://x/'], { input: Buffer.concat([size, Buffer.from(text)]) }).stdout.subarray(4).toString(), '{"done":true}');
  assert.deepEqual(remove('chrome', home, data), [host, script]);
  assert.ok(!fs.existsSync(places('chrome', home, data).host));
});
test('the setup names the id that the key of the extension gives', () => {
  const { key } = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/chrome/src/manifest.json'), 'utf8'));
  assert.equal(EXTENSION, [...crypto.createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32)].map(c => String.fromCharCode(97 + parseInt(c, 16))).join(''));
});
