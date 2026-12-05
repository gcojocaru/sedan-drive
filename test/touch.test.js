import test from 'node:test';
import assert from 'node:assert/strict';
import { steerAt } from '../touch.js';

test('the steering zone: a deadzone in the middle, finer near it, the full lock short of the ends, left positive', () => {
  assert.equal(steerAt(0, 84), 0); assert.equal(steerAt(6, 84), 0, 'deadzone');
  assert.equal(steerAt(-0.8 * 84, 84), 1); assert.equal(steerAt(84, 84), -1); assert.equal(steerAt(300, 84), -1, 'a finger slid off the end');
  const half = steerAt(-42, 84); assert.ok(half > 0.3 && half < 0.5, 'halfway out is under half the lock: ' + half);
  assert.equal(steerAt(-30, 84), -steerAt(30, 84));
});
