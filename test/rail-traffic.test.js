import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, kindOf, railLines, railCars, railBodies, railHit, nearer, carEnd } from '../rail-traffic.js';

const way = (g, railway = 'tram') => ({ g, t: { railway } });

test('rail ways join into routes from open end to open end, straight on at switches, shared track run one way', () => {
  const lines = railLines([
    way([[0, 0], [100, 0]]), way([[200, 0], [100, 0]]), way([[200, 0], [300, 0]]), // one straight tram line in three ways, one reversed
    way([[100, 0], [150, 60]]), // a branch off at a switch, turning 50°
    way([[0, 50], [600, 50]], 'rail'), way([[0, 90], [100, 90]], 'rail'), // a main line and a siding too short for a train
    way([[0, 120], [400, 120]], 'platform'), way([[0, 150], [400, 150]], 'funicular'),
    way([[0, 300], [200, 300], [200, 400], [0, 400], [0, 300]]) // a loop: no open end, so nothing runs on it
  ]);
  const tram = lines.filter(l => l.kind === 'tram'), train = lines.filter(l => l.kind === 'train');
  assert.deepEqual(tram.map(l => Math.round(l.L)), [300, 178], 'the main line, and the branch on to the line\'s end');
  assert.ok(tram[0].g.every(p => p[1] === 0), 'straight on at the switch');
  const toward = l => { const a = l.g.findIndex(p => p[0] === 100 && p[1] === 0), b = l.g.findIndex(p => p[0] === 0 && p[1] === 0); return (b > a) !== l.back; };
  assert.equal(toward(tram[0]), toward(tram[1]), 'both run the shared track the same way');
  assert.equal(train.length, 1); assert.equal(train[0].L, 600);
  const again = railLines([way([[0, 0], [100, 0]]), way([[200, 0], [100, 0]]), way([[200, 0], [300, 0]])]);
  assert.deepEqual(again.map(l => l.L), [300]); assert.deepEqual(railLines([way([[0, 0], [100, 0]]), way([[200, 0], [100, 0]]), way([[200, 0], [300, 0]])]), again, 'the same lines every time');
  assert.equal(kindOf({ railway: 'light_rail' }), 'tram'); assert.equal(kindOf({ railway: 'subway' }), 'train'); assert.equal(kindOf({}), null);
});

test('vehicles run the line on a timetable, a car at a time, wholly on it and facing the way they go', () => {
  const [line] = railLines([way([[0, 0], [1000, 0]], 'rail')]), k = KINDS.train, way1 = Math.sign(line.g.at(-1)[0] - line.g[0][0]) * (line.back ? -1 : 1);
  const seen = new Set();
  for (let t = 0; t < 2 * line.every; t += 0.5) for (const c of railCars([line], t)) {
    seen.add(c.id); assert.ok(c.x - c.len / 2 >= -1e-6 && c.x + c.len / 2 <= 1000 + 1e-6, 'wholly on the line'); assert.ok(Math.abs(c.z) < 1e-9);
    assert.ok(Math.abs(Math.cos(c.h) - way1) < 1e-9, 'facing its way');
  }
  assert.ok(seen.size >= k.cars * 2, `${seen.size} cars over two departures`);
  let t0 = 0; while (railCars([line], t0).length < k.cars - 1 || railCars([line], t0 + 1).length < k.cars - 1) t0 += 1;
  const a = railCars([line], t0), b = railCars([line], t0 + 1), same = a.find(c => b.some(d => d.id === c.id));
  assert.ok(same, 'a car keeps its id'); const next = b.find(d => d.id === same.id);
  assert.ok(Math.abs(Math.abs(next.x - same.x) - k.v) < 1e-6, 'moves at its speed');
  const cars = railCars([line], t0); for (let i = 1; i < cars.length; i++) if (cars[i].id.split(':')[1] === cars[i - 1].id.split(':')[1]) assert.ok(Math.abs(Math.abs(cars[i].x - cars[i - 1].x) - (k.len + k.gap)) < 1e-6, 'coupled');
});

test('the cars are bodies to keep clear of, block the spot they cover, and only stop a move towards them', () => {
  const c = { x: 0, z: 0, h: 0, len: 10, width: 2.4, v: 8 };
  const bodies = railBodies([c]); assert.ok(bodies.length >= 3 && bodies.every(b => Math.abs(b.x) <= 5 && b.z === 0 && b.r > 1 && b.v === 8));
  assert.equal(railHit([c], 4.5, 1), c); assert.equal(railHit([c], 5.5, 0), null); assert.equal(railHit([c], 0, 1.3), null);
  const turned = { ...c, h: Math.PI / 2 }; assert.equal(railHit([turned], 0, -4.5), turned, 'h = π/2 runs along −z');
  assert.ok(nearer(c, 0, 4, 0, 3)); assert.ok(!nearer(c, 0, 1, 0, 2), 'backing away'); assert.ok(!nearer(c, -2, 1, 2, 1), 'alongside');
});

test('each train has a driver\'s cab at both ends: the leading car\'s front and the last car\'s back', () => {
  const lines = railLines([way([[0, 0], [2000, 0]], 'rail')]); let cars = [];
  for (let t = 0; t < 600 && cars.length < KINDS.train.cars; t += 5) { const all = railCars(lines, t); cars = all.filter(c => c.id.split(':')[1] === all[0]?.id.split(':')[1]); }
  assert.equal(cars.length, KINDS.train.cars);
  assert.deepEqual(cars.map(c => carEnd(c, KINDS.train.cars)), [1, 0, 0, 0, 0, -1]);
  const lead = cars.find(c => carEnd(c, 6) === 1), last = cars.find(c => carEnd(c, 6) === -1), fx = Math.cos(lead.h), fz = -Math.sin(lead.h);
  assert.ok((lead.x - last.x) * fx + (lead.z - last.z) * fz > 0, 'the leading car is ahead along the way they run');
  assert.equal(carEnd({ id: 'bus7' }, 1), 1, 'a bus is all one car, and leads');
  assert.equal(carEnd({ id: '0:3:1' }, 2), -1);
});
