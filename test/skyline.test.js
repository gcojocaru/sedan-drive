import test from 'node:test';
import assert from 'node:assert/strict';
import { thinRing, planSkyline } from '../skyline.js';

const box = (x, z, w = 20) => [[x, z], [x + w, z], [x + w, z + w], [x, z + w]];

test('thinning keeps a point every step metres and no closing point on top of the first', () => {
  const ring = [[0, 0], [1, 0], [5, 0], [10, 0], [10, 10], [0, 10], [0, 1]];
  assert.deepEqual(thinRing(ring, 3), [[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]]);
});

test('the skyline takes the tallest and nearest first, within the budget, and leaves the map its own buildings', () => {
  const blds = [
    { ring: box(2000, 0), h: 20, min: 0 }, // far and low
    { ring: box(800, 0), h: 30, min: 0 }, // near
    { ring: box(0, 3000), h: 200, min: 0 }, // far but a tower
    { ring: box(600, 600), h: 25, min: 0 }, // where a building of the map stands
    { ring: box(900, 900, 1.5), h: 60, min: 0 }, // a sliver
    { ring: box(700, 0), h: 10, min: 10 }, // nothing between bottom and top
  ];
  const taken = (x, z) => Math.hypot(x - 610, z - 610) < 5;
  const all = planSkyline(blds, { budget: 100, taken });
  assert.deepEqual(all.map(b => b.h), [200, 30, 20]);
  assert.ok(Math.abs(all[1].d - Math.hypot(810, 10)) < 1e-9);
  assert.deepEqual(planSkyline(blds, { budget: 8, taken }).map(b => b.h), [200, 30], 'four outline points each');
  assert.deepEqual(planSkyline(blds, { budget: 7, taken }).map(b => b.h), [200]);
});
