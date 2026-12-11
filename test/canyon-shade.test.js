import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shadeGrid, builtUp, directShare, aoKeep } from '../canyon-shade.js';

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

test('directShare: the sun\'s share of the light, most on a clear day, little under cloud or the moon', () => {
  const clear = directShare(4.6, 0.55, 0.8), overcast = directShare(1.4, 0.7, 0.8), moon = directShare(0.14, 0.24, 0.3);
  assert.ok(clear > 0.7 && clear < 0.85, String(clear));
  assert.ok(overcast < clear && overcast > 0.3, String(overcast));
  assert.ok(moon < 0.25, String(moon));
  assert.equal(directShare(0, 0, 0), 0); assert.equal(directShare(2, 0, 0), 1); assert.equal(directShare(-1, 1, 1), 0);
});

test('aoKeep: occlusion takes only the light that isn\'t straight sunlight', () => {
  assert.equal(aoKeep(0.75, 1, 1), 1); // open ground keeps all its light
  assert.ok(Math.abs(aoKeep(0.75, 0, 0.4) - 0.4) < 1e-9); // in shade it all counts
  const sunny = aoKeep(0.75, 1, 0.4); // sunlit ground beside a car: no dark halo, only the sky's share goes
  assert.ok(sunny > 0.8 && sunny < 1, String(sunny));
  assert.ok(Math.abs(aoKeep(0, 1, 0.4) - 0.4) < 1e-9); // at night (no sun) the occlusion is all there
  assert.ok(aoKeep(0.4, 1, 0.4) < sunny); // under cloud the sun's share is smaller, so more of it shows
  assert.equal(aoKeep(1, 0, 0.4), 1); // (no light at all to occlude)
});
