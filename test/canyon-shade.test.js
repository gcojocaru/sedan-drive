import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shadeGrid, builtUp } from '../canyon-shade.js';

const box = (x0, z0, x1, z1, h, extra = {}) => ({ outer: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], holes: [], h, g: 0, minH: -Infinity, ...extra });
const at = (grid, half, n, x, z) => grid[Math.floor((z + half) / (2 * half / n)) * n + Math.floor((x + half) / (2 * half / n))];

test('the ground is shaded at the foot of walls and most in a narrow street, and open far from buildings', () => {
  const half = 100, n = 200; // 1 m cells
  // two 20 m tall blocks with a 12 m street between them (x from -6 to 6), and open ground to the east past x = 40
  const g = shadeGrid([box(-40, -60, -6, 60, 20), box(6, -60, 40, 60, 20)], half, n);
  const street = at(g, half, n, 0, 0), foot = at(g, half, n, 41, 0), open = at(g, half, n, 85, 0), inside = at(g, half, n, -25, 0);
  assert.ok(inside > 0.9, 'inside ' + inside);
  assert.ok(street > 0.45 && street < 0.75, 'street ' + street);
  assert.ok(foot > 0.3 && foot < street + 0.15, 'foot of the outer wall ' + foot);
  assert.ok(open < 0.03, 'open ground ' + open);
});

test('low buildings shade less, raised ones not at all, and a courtyard is ground', () => {
  const half = 50, n = 100;
  const low = shadeGrid([box(-10, -10, 10, 10, 4)], half, n), tall = shadeGrid([box(-10, -10, 10, 10, 30)], half, n);
  assert.ok(at(low, half, n, 13, 0) < at(tall, half, n, 13, 0) * 0.5);
  assert.equal(at(shadeGrid([box(-10, -10, 10, 10, 30, { minH: 4 })], half, n), half, n, 0, 0), 0, 'a building on columns');
  const yard = { ...box(-30, -30, 30, 30, 15), holes: [[[-20, -20], [20, -20], [20, 20], [-20, 20]]] };
  const y = shadeGrid([yard], half, n);
  assert.ok(at(y, half, n, 0, 0) < at(y, half, n, -19, 0) && at(y, half, n, -19, 0) < at(y, half, n, -25, 0), 'the courtyard is open ground, darkest at its walls');
});

test('how built-up an area is: the ground under buildings, by their height, full at 30%', () => {
  assert.equal(builtUp([], 100), 0);
  assert.equal(builtUp([box(-100, -100, 100, -40, 20)], 100), 1); // 30% under a 20 m block
  assert.ok(Math.abs(builtUp([box(-100, -100, 100, -40, 6)], 100) - 0.5) < 1e-9); // the same under 6 m houses: half
  assert.equal(builtUp([box(-100, -100, 100, 100, 30, { minH: 5 })], 100), 0); // a raised one, on columns
});
