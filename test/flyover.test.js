import test from 'node:test';
import assert from 'node:assert/strict';
import { flyover, pickLandmark } from '../flyover.js';
import { orbitPose } from '../drive-core.js';

const box = (x, z, h, w = 20, mon = false) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - w / 2, z1: z + w / 2, h, mon });
const flat = () => 0, near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);

test('the landmark: the most striking building near the car, a monument before a taller plain block', () => {
  const blds = [box(100, 0, 40), box(-80, 50, 50, 30, true), box(900, 0, 300), box(30, 30, 12)];
  assert.deepEqual(pickLandmark(blds, 0, 0, flat), { x: -80, z: 50, top: 50, size: Math.hypot(30, 30) });
  assert.equal(pickLandmark([box(900, 0, 300), box(30, 30, 12)], 0, 0, flat), null, 'a tower too far away, a house too low');
  assert.equal(pickLandmark([box(100, 0, 40)], 0, 0, () => 30), null, 'height above its own ground');
});

test('the flight starts high beyond the landmark looking at it, and lands on the orbit round the car', () => {
  const st = { pos: { x: 10, z: -5 }, h: 0.4 }, end = orbitPose(st, 0), L = { x: 210, z: -5, top: 50, size: 30 };
  const fly = flyover({ x: 10, z: -5, h: 0.4, y: 0 }, end, L);
  const a = fly.at(0), b = fly.at(1);
  assert.ok(near(b.pos, end.pos) && near(b.look, end.look), 'ends where the orbit starts');
  assert.ok(a.pos[0] > L.x + 100 && a.pos[1] > L.top + 30, 'beyond the landmark and above it: ' + a.pos);
  assert.ok(Math.abs(a.look[0] - L.x) < 1e-9 && Math.abs(a.look[2] - L.z) < 1e-9, 'looking at it');
  assert.ok(fly.seconds >= 5 && fly.seconds <= 8);
  let prev = a.pos;
  for (let i = 1; i <= 100; i++) { const p = fly.at(i / 100).pos; assert.ok(Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) < 25, 'no jumps'); prev = p; }
});

test('the flight climbs over a tower in its way, and without a landmark starts behind the car', () => {
  const st = { pos: { x: 0, z: 0 }, h: 0 }, end = orbitPose(st, 0), L = { x: 300, z: 0, top: 30, size: 20 };
  const tower = (x, z, y) => Math.abs(x - 150) < 20 && Math.abs(z) < 20 && y < 140;
  const fly = flyover({ x: 0, z: 0, h: 0, y: 0 }, end, L, tower);
  for (let i = 0; i <= 100; i++) { const p = fly.at(i / 100).pos; assert.ok(!tower(p[0], p[2], p[1] - 6), '6 m clear of the tower at ' + i + '%: ' + p); }
  const drop = [0.8, 0.9, 0.99].map(u => fly.at(u).pos);
  assert.ok(drop.every(p => Math.abs(p[0] - end.pos[0]) < 1e-9 && Math.abs(p[2] - end.pos[2]) < 1e-9), 'the last part drops straight down onto the end');
  assert.ok(drop[0][1] > drop[1][1] && drop[1][1] > drop[2][1]);
  const bare = flyover({ x: 0, z: 0, h: 0, y: 0 }, end, null).at(0).pos;
  assert.ok(bare[0] < -100 && bare[1] > 40, 'from behind and above: ' + bare);
});
