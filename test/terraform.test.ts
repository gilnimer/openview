import assert from 'node:assert/strict';
import test from 'node:test';
import { terraform } from '../packages/terraform/src/reader.ts';
import type { Rows } from '../packages/engine/src/types.ts';
import { contextWith } from './context.ts';

const FILES: Record<string, string> = {
  '/infra/main.tf': 'variable "size" {}\nvariable "db_password" {}\nresource "aws_vpc" "main" {\n  cidr = "10.0.0.0/16"\n}\nresource "aws_instance" "web" {\n  count = var.size\n  vpc   = aws_vpc.main.id\n  name  = "web-${count.index}"\n  password = var.db_password\n}\nmodule "far" {\n  source = "git::https://example.com/far.git"\n}\n',
  '/infra/dev.tfvars': 'size = 1\ndb_password = "hunter2"\n', '/infra/prod.tfvars': 'size = 2\ndb_password = "hunter3"\n', '/infra/below/other.tf': 'resource "aws_vpc" "not_this" {}\n',
};
const context = contextWith(FILES);
const read = (...args: any[]) => terraform.read.terraform(context, ...args) as Promise<Rows>;

test('each tfvars file is an env, and a count gives a row for each one', async () => {
  const r = await read('../infra', 'resources');
  assert.deepEqual(r.rows.map(x => `${x.env} ${x.address} ${x.file}:${x.line}`).sort(), ['dev aws_instance.web[0] /infra/main.tf:6', 'dev aws_vpc.main /infra/main.tf:3', 'prod aws_instance.web[0] /infra/main.tf:6', 'prod aws_instance.web[1] /infra/main.tf:6', 'prod aws_vpc.main /infra/main.tf:3']);
});
test('a link goes from one resource to the other', async () => { assert.deepEqual((await read('../infra', 'links')).rows.filter(l => l.to_kind === 'resource').map(l => [l.from, l.to]), [['aws_instance.web', 'aws_vpc.main']]); });
test('a secret is not read, in any table', async () => {
  for (const t of ['resources', 'attributes', 'references', 'links', 'modules', 'inputs', 'variables', 'values', 'outputs', 'providers', 'settings', 'locals', 'ids']) assert.doesNotMatch(JSON.stringify(await read('../infra', t)), /hunter/, t);
});
test('a module that is not here is named', async () => { assert.match((await read('../infra', 'modules')).gaps[0].says, /line 12: module far .* is not on this machine/); });
test('a table and a folder that are not there are errors', async () => {
  await assert.rejects(read('../infra', 'things'), /has no table things\. It has: resources/);
  await assert.rejects(read('../nothing', 'resources'), /There is no folder \/nothing/);
});
