import assert from 'node:assert/strict';
import test from 'node:test';
import { fromAddress, toAddress } from '../packages/engine/src/address.ts';

test('an address is one that a person can read, and gives the same values back', () => {
  assert.equal(toAddress({ page: 'backlog', record: 'tasks/order-desks' }), 'page=backlog&record=tasks/order-desks');
  for (const v of [{}, { a: '' }, { text: '12', number: 12 }, { yes: true, none: null, list: ['a b', { c: 1 }] }, { 'odd:': 'a+b & c=d #1 %20 é "x"', b: '/a b/c.md' }])
    assert.deepEqual(fromAddress('#' + toAddress(v)), v);
  assert.deepEqual(fromAddress(toAddress({ a: undefined, b: 'x' })), { b: 'x' });
});
test('a part that is not name=text is named', () => {
  for (const bad of ['page', '=x', 'n:={', 'a=%zz']) assert.throws(() => fromAddress(bad), new RegExp(`cannot be read: ${bad.replace(/[{%]/g, '\\$&')}`));
});
