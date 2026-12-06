import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRoads } from '../road-layout.js';
import { planCovers } from '../street-covers.js';
import { seeded } from '../geom.js';

const street = (g, t = {}, walk = true) => ({ g, hw: 4, walk, t: { highway: 'residential', ...t }, name: '' });

test('manholes lie in the lanes and drains in both gutters, spaced along the street and clear of the junction', () => {
  const main = street([[0, 0], [150, 0], [300, 0]]), cross = street([[150, -60], [150, 0], [150, 60]]);
  prepareRoads([main, cross], 'right');
  const { manholes, drains } = planCovers([main, cross], seeded(5));
  const onMain = list => list.filter(([, z]) => Math.abs(z) < 5);
  const m = onMain(manholes), d = onMain(drains);
  assert.ok(m.length >= 3 && m.length <= 9, `${m.length} manholes on 300 m`);
  for (const [x, z, a] of m) { assert.ok(Math.abs(z) <= 4 * 0.6 + 1e-9); assert.ok(Math.abs(x - 150) > 4, 'not in the junction'); assert.ok(Math.abs(Math.sin(a)) < 1e-9); }
  for (const side of [-1, 1]) {
    const row = d.filter(([, z]) => Math.abs(z - side * 3.7) < 1e-9).map(([x]) => x).sort((a, b) => a - b);
    assert.ok(row.length >= 7, `${row.length} drains on one side`);
    for (let i = 1; i < row.length; i++) if (row[i - 1] > 150 === row[i] > 150) assert.ok(row[i] - row[i - 1] >= 22 - 1e-9 && row[i] - row[i - 1] <= 34 + 1e-9);
  }
  assert.ok(drains.every(([x, z]) => !(Math.abs(x - 150) < 4 && Math.abs(z) < 4)), 'no drain in the junction box');
});

test('no drains without kerbs, nothing on bridges or narrow lanes, and the same plan for the same seed', () => {
  const lane = street([[0, 0], [200, 0]], {}, false), bridge = street([[0, 50], [200, 50]], { bridge: 'yes' }), path = { ...street([[0, 90], [200, 90]]), hw: 1.5 };
  prepareRoads([lane, bridge, path], 'right');
  const got = planCovers([lane, bridge, path], seeded(9));
  assert.equal(got.drains.length, 0);
  assert.ok(got.manholes.length > 0 && got.manholes.every(([, z]) => Math.abs(z) < 5));
  assert.deepEqual(planCovers([lane, bridge, path], seeded(9)), got);
});
