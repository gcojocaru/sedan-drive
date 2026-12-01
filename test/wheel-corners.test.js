import test from 'node:test';
import assert from 'node:assert/strict';
import { cornerHubs } from '../wheel-corners.js';

const p = (x, z) => ({ x, z });

test('four wheels, one per corner', () => {
  const hubs = [p(1.3, -0.85), p(1.3, 0.85), p(-1.3, -0.85), p(-1.3, 0.85)];
  assert.deepEqual(cornerHubs(hubs), { front_L: 0, front_R: 1, rear_L: 2, rear_R: 3 });
});

test('a steering wheel and a shaft named a wheel too do not ride the axle', () => {
  // the Skoda: the four wheels at the corners, the steering wheel inset in the front left, the shaft down the middle
  const hubs = [p(1.3, -0.85), p(1.3, 0.85), p(-1.3, -0.85), p(-1.3, 0.85), p(0.5, -0.41), p(-0.05, 0)];
  assert.deepEqual(cornerHubs(hubs), { front_L: 0, front_R: 1, rear_L: 2, rear_R: 3 });
});

test('a spare nearer the middle loses to the wheel at that corner', () => {
  const hubs = [p(1.3, -0.85), p(1.3, 0.85), p(-1.3, -0.85), p(-1.3, 0.85), p(-1.05, -0.3)];
  assert.deepEqual(cornerHubs(hubs), { front_L: 0, front_R: 1, rear_L: 2, rear_R: 3 });
});

test('fewer than four hubs is no wheel set', () => {
  assert.equal(cornerHubs([p(1.3, -0.85), p(1.3, 0.85), p(-1.3, -0.85)]), null);
});
