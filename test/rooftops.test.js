import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roofClutter } from '../rooftops.js';
import { seeded, inPoly } from '../geom.js';

const rect = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]];
const corners = ({ x, z, w, d, a }) => { const c = Math.cos(a), s = Math.sin(a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + c * u * w / 2 - s * v * d / 2, z + s * u * w / 2 + c * v * d / 2]); };

test('a flat office roof carries housings, AC units and vents, all inside its outline and standing on it', () => {
  const outer = rect(40, 25);
  for (let seed = 1; seed < 20; seed++) {
    const got = roofClutter({ shape: 'flat', outer, base: () => 20, top: 20.5, area: 1000, tall: 20.5, plant: 1, rnd: seeded(seed) });
    assert.ok(got.some(o => o.kind === 'ac') && got.some(o => o.kind === 'vent') && got.some(o => o.kind === 'housing'));
    for (const o of got) { assert.equal(o.y, 20); for (const [x, z] of corners(o)) assert.ok(inPoly(x, z, outer), `${o.kind} pokes out of the roof`); }
  }
});

test('flat roofs: a home carries less machinery than an office, a small one only a vent, and no clutter in a courtyard', () => {
  const count = (plant, seed) => roofClutter({ shape: 'flat', outer: rect(30, 30), base: () => 10, top: 10, area: 900, tall: 10, plant, rnd: seeded(seed) }).filter(o => o.kind === 'ac').length;
  let home = 0, office = 0; for (let s = 1; s < 30; s++) { home += count(0.25, s); office += count(1, s); }
  assert.ok(office > 2.5 * home);
  assert.deepEqual(roofClutter({ shape: 'flat', outer: rect(5, 5), base: () => 3, top: 3, area: 25, rnd: seeded(1) }), []);
  const hole = [[5, 5], [25, 5], [25, 25], [5, 25]];
  for (const o of roofClutter({ shape: 'flat', outer: rect(30, 30), holes: [hole], base: () => 10, top: 10, area: 500, plant: 1, rnd: seeded(2) })) assert.ok(!inPoly(o.x, o.z, hole));
});

test('a mansard block gets a chimney stack with pots on its party walls, one per wall between two neighbours, rising above the roof', () => {
  const plan = (outer, party, seed) => roofClutter({ shape: 'mansard', outer, party, base: () => 21, top: 21, area: 280, tall: 18, rnd: seeded(seed) });
  const left = [[0, 0], [20, 0], [20, 14], [0, 14]], right = [[20, 14], [20, 0], [40, 0], [40, 14]].reverse(); // they share x = 20, one ring each way round
  for (let seed = 1; seed < 10; seed++) {
    const a = plan(left, [false, true, false, false], seed), b = plan(right, right.map((p, i) => p[0] === 20 && right[(i + 1) % 4][0] === 20), seed);
    const stacks = [...a, ...b].filter(o => o.kind === 'stack');
    assert.equal(stacks.length, 1, 'one stack on the shared wall');
    const s = stacks[0]; assert.ok(Math.abs(s.x - 20) < 1e-9 && s.z > 2 && s.z < 12, 'straddling the wall'); assert.ok(Math.abs(Math.cos(s.a)) < 1e-9, 'running along it');
    assert.ok(s.y < 21 && s.y + s.h > 22.3, 'from inside the roof to well above it');
    const pots = [...a, ...b].filter(o => o.kind === 'pot'); assert.ok(pots.length >= 1 && pots.length <= 4);
    assert.ok(pots.every(p => Math.abs(p.y - s.y - s.h) < 1e-9), 'the pots sit on the stack');
  }
});

test('a house chimney goes through its pitched roof and above the ridge', () => {
  const base = (x, z) => 6 + Math.min(z, 8 - z) * 0.7; // a gabled roof, ridge along x at 8.8
  for (let seed = 1; seed < 15; seed++) for (const o of roofClutter({ shape: 'pitched', outer: rect(10, 8), base, top: 8.8, area: 80, tall: 6, rnd: seeded(seed) }).filter(o => o.kind === 'stack')) {
    assert.ok(o.y < base(o.x, o.z)); assert.ok(o.y + o.h > 8.8 + 0.4);
  }
});
