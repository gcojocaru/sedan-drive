import test from 'node:test';
import assert from 'node:assert/strict';
import { cycleNet, createCyclists } from '../cyclists.js';
import { seeded } from '../geom.js';

const lane = (a, b) => [a, b];

test('bike lanes join where one runs on into the next, and a cycle path is ridden both ways on its right', () => {
  const net = cycleNet([lane([0, 0], [50, 0]), lane([54, 0], [100, 0]), lane([50, 2], [0, 2])], [{ g: [[0, 30], [100, 30]], t: { highway: 'cycleway' }, type: 'cycleway' }]);
  assert.equal(net.length, 5);
  const [a, b, back] = net;
  assert.deepEqual(a.next, [b], 'on into the next lane, not back the other way');
  assert.equal(back.next.length, 0);
  const [east, west] = net.slice(3);
  assert.ok(east.g[0][1] > 30 && west.g[0][1] < 30, 'keeping right: (−dz, dx) of each way');
});

test('cyclists ride along, stop for the car in their way, and wait at a red light', () => {
  const net = cycleNet([lane([0, 0], [80, 0]), lane([86, 0], [200, 0])], []);
  const C = createCyclists(net, { rand: seeded(3), max: 1, radius: 500 });
  C.setLevel(3);
  for (let i = 0; i < 20 && !C.riders.length; i++) C.step(0.5, { x: 0, z: 0 }, []);
  const r = C.riders[0]; assert.ok(r, 'one rider');
  r.on = net[0]; r.s = 0; r.v = 4;
  const car = { x: 30, z: 0, h: 0, v: 0 };
  for (let i = 0; i < 200; i++) C.step(0.05, car, []);
  assert.ok(r.x < 30 - 2.5 && r.v < 0.1, 'pulled up behind the car: ' + r.x);
  const red = { state: 'red', cx: 83, cz: 0, ux: 1, uz: 0, half: 3 }; // (its stop line across the lanes' gap)
  for (let i = 0; i < 400; i++) C.step(0.05, { x: 0, z: 50 }, [red]);
  assert.ok(Math.abs(r.x - 80) < 0.5 && r.v === 0, 'waiting at the end of the lane: ' + r.x);
  red.state = 'green';
  for (let i = 0; i < 100; i++) C.step(0.05, { x: 0, z: 50 }, [red]);
  assert.ok(r.x > 86, 'over the junction on green: ' + r.x);
  assert.equal(C.hit(r.x + 1, r.z, 0), r);
  C.bump(r); assert.equal(r.state, 'stagger');
});

test('the first riders start at once, even where the camera looks; later ones only out of sight', () => {
  const net = cycleNet([lane([0, 0], [150, 0]), lane([0, 10], [150, 10])], []);
  const C = createCyclists(net, { rand: seeded(5), max: 6, radius: 200, seen: () => true });
  C.setLevel(3, 0, 0);
  assert.equal(C.riders.length, 6);
  C.riders.length = 0; C.setLevel(2);
  for (let i = 0; i < 20; i++) C.step(0.5, { x: 0, z: 0 }, []);
  assert.equal(C.riders.length, 0, 'none appear on screen');
});
