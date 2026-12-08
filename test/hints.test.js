import test from 'node:test';
import assert from 'node:assert/strict';
import { HINTS, nextHint, readShown } from '../hints.js';

const base = { t: 10, dark: false, headlights: false, stuck: 0, offRoad: 0, job: false, jobs: 0, idle: 0, cash: 0, cheapest: 40, garageSeen: false, touch: false };

test('hints only show after something goes wrong, once, and not right after another', () => {
  assert.equal(nextHint(base, [], 99), null, 'nothing to say in normal driving');
  assert.equal(nextHint({ ...base, dark: true }, [], 99), null, 'no dark-lights hint anymore');
  assert.equal(nextHint({ ...base, idle: 30 }, [], 99), null, 'no idle hint anymore');
  assert.equal(nextHint({ ...base, cash: 40 }, [], 99), null, 'no garage nudge anymore');
  assert.equal(nextHint({ ...base, stuck: 5 }, [], 99).id, 'reset');
  assert.equal(nextHint({ ...base, offRoad: 9 }, [], 99).id, 'reset');
  assert.equal(nextHint({ ...base, stuck: 5 }, ['reset'], 99), null, 'once');
  assert.equal(nextHint({ ...base, stuck: 5 }, [], 10), null, 'not within 30 s of the last');
});

test('touch wording is used for the reset hint', () => {
  assert.match(nextHint({ ...base, stuck: 5, touch: true }, [], 99).text, /•••/);
});

test('stored ids are filtered to known hints', () => {
  assert.deepEqual(readShown(['reset', 'lights', 'nope', 3]), ['reset']); assert.deepEqual(readShown('x'), []);
  assert.equal(new Set(HINTS.map(h => h.id)).size, HINTS.length);
});
