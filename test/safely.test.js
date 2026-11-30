import test from 'node:test';
import assert from 'node:assert/strict';
import { safely } from '../safely.js';

test('a part that throws is reported once, tried again, and left off after three failures; other parts carry on', () => {
  const told = [], run = safely((name, e) => told.push(name + ': ' + e.message)); let calls = 0;
  assert.equal(run('sound', () => 7), 7);
  for (let i = 0; i < 6; i++) assert.equal(run('others', () => { calls++; throw new Error('bad packet'); }), undefined);
  assert.equal(calls, 3); assert.deepEqual(told, ['others: bad packet']);
  assert.equal(run('sound', () => 8), 8, 'another part is untouched');
});

test('a part that fails now and then keeps running until it has failed three times', () => {
  const run = safely(); let ok = 0;
  for (let i = 0; i < 10; i++) run('x', () => { if (i === 2 || i === 5) throw new Error('once'); ok++; });
  assert.equal(ok, 8);
});
