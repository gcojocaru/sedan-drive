import test from 'node:test';
import assert from 'node:assert/strict';
import { parkingSides, bikeSides, widenForParking, kerbRows, bikeMarks, PARK, BIKE } from '../kerb-parking.js';
import { prepareRoads, laneLayout } from '../road-layout.js';

const street = (t = {}, extra = {}) => ({ g: [[0, 0], [200, 0]], t: { highway: 'residential', ...t }, type: t.highway || 'residential', hw: 3.5, walk: true, drive: true, ...extra });
const box = (x0, z0, x1, z1) => ({ outer: [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], holes: [] });

test('the parking tags, both schemes', () => {
  assert.deepEqual(parkingSides({ 'parking:both': 'lane' }), [true, true]);
  assert.deepEqual(parkingSides({ 'parking:left': 'lane', 'parking:right': 'no' }), [true, false]);
  assert.deepEqual(parkingSides({ 'parking:both': 'lane', 'parking:right': 'no' }), [true, false]);
  assert.deepEqual(parkingSides({ 'parking:lane:both': 'parallel' }), [true, true]);
  assert.deepEqual(parkingSides({ 'parking:lane:right': 'no_stopping' }), [false, false]);
  assert.deepEqual(parkingSides({ 'parking:both': 'separate' }), [false, false]);
  assert.equal(parkingSides({}), null);
});

test('a city street is widened by a strip each side where the buildings leave room', () => {
  const open = street(), tight = street({}, { g: [[0, 100], [200, 100]] }), main = street({ highway: 'primary' }, { type: 'primary', g: [[0, 200], [200, 200]] });
  const n = widenForParking([open, tight, main], [box(20, 104, 180, 112), box(20, 88, 180, 96)]); // walls 4 m off the tight street
  assert.equal(n, 1);
  assert.equal(open.hw, 3.5 + PARK);
  assert.deepEqual(open.park.sides, [true, true]);
  assert.equal(tight.hw, 3.5); assert.equal(tight.park, undefined);
  assert.equal(main.park, undefined); // untagged main roads don't park
  assert.ok(Math.abs(laneLayout(open, 'right').edge - (3.5 - 0.35)) < 1e-9); // the lanes stay as they were
});

test('tags decide, and a mapped width keeps its size', () => {
  const none = street({ 'parking:both': 'no' }), primary = street({ highway: 'primary', 'parking:right': 'lane' }, { type: 'primary' });
  const wide = street({ width: '14' }, { hw: 7 }), narrow = street({ width: '7' }), bridge = street({ bridge: 'yes' }), lane = street({}, { walk: false });
  widenForParking([none, primary, wide, narrow, bridge, lane], []);
  assert.equal(none.park, undefined);
  assert.deepEqual(primary.park.sides, [false, true]);
  assert.equal(wide.hw, 7); assert.ok(wide.park); // the strip comes out of the mapped 14 m
  assert.equal(narrow.park, undefined); // 7 m leaves no room for lanes and strips
  assert.equal(bridge.park, undefined);
  assert.equal(lane.park, undefined); // no sidewalks: not a city street
});

test('cars line the strips, facing the traffic beside them, clear of junctions and crossings', () => {
  const a = street(), b = street({ highway: 'residential' }, { g: [[100, -60], [100, 0], [100, 60]] }); // b crosses a at (100, 0)
  a.nodes = [1, 9, 2]; a.g = [[0, 0], [100, 0], [200, 0]]; b.nodes = [3, 9, 4];
  widenForParking([a, b], []);
  prepareRoads([a, b], 'right');
  const cars = [], add = c => (cars.push(c), true);
  kerbRows([a], [[50, 0, 8]], add);
  assert.ok(cars.length > 15);
  for (const c of cars) {
    assert.ok(Math.abs(Math.abs(c.z) - (a.hw - PARK / 2)) < 1e-6); // in the strip
    assert.ok(Math.abs(c.x - 100) > 9 && Math.hypot(c.x - 50, c.z) > 8); // off the junction and the crossing
    const right = c.z > 0; // (-dz, dx) of +x is +z: the right side, where traffic runs along +x
    assert.ok(Math.abs(Math.cos(c.h) - (right ? 1 : -1)) < 0.01);
  }
  assert.ok(cars.some(c => c.z > 0) && cars.some(c => c.z < 0));
  const few = []; kerbRows([a], [], c => (few.push(c), true), 5);
  assert.equal(few.length, 5);
});

test('a narrow one-way street parks on one kerb, inside its width, its lane moved over', () => {
  const rue = street({ oneway: 'yes' }), walls = [box(20, 5.5, 180, 15), box(20, -15, 180, -5.5)]; // walls 5.5 m off: no room to widen
  widenForParking([rue], walls, 'right');
  assert.equal(rue.hw, 3.5);
  assert.deepEqual(rue.park.sides, [false, true]); // the driving side's kerb
  const L = laneLayout(rue, 'right');
  assert.ok(Math.abs(L.shift + PARK / 2) < 1e-9); // the lane sits left of the middle, away from the cars
  assert.ok(L.edge * 2 >= 2.75);
  assert.ok(Math.abs(L.shift) + L.edge <= rue.hw - 0.35 + 1e-9);
  const uk = street({ oneway: 'yes' });
  widenForParking([uk], walls, 'left');
  assert.deepEqual(uk.park.sides, [true, false]);
  assert.ok(laneLayout(uk, 'left').shift > 0);
  prepareRoads([rue], 'right');
  const cars = []; kerbRows([rue], [], c => (cars.push(c), true));
  assert.ok(cars.length && cars.every(c => c.z > 0 && Math.abs(Math.cos(c.h) - 1) < 0.01)); // right kerb, facing the one way
});

test('the lane dividers move with the lanes', () => {
  const r = street({ lanes: '2', oneway: 'yes', 'parking:left': 'lane' }, { hw: 5 });
  widenForParking([r], [], 'right');
  const L = laneLayout(r, 'right');
  assert.equal(L.dividers.length, 1);
  assert.ok(Math.abs(L.dividers[0].offset - L.shift) < 1e-9); // between the two lanes, which sit right of the strip
});

test('traffic drives the moved lane', async () => {
  const { laneGraph } = await import('../traffic.js');
  const rue = street({ oneway: 'yes', 'parking:right': 'lane' }), two = street({ 'parking:left': 'lane' }, { hw: 5.5, g: [[0, 50], [200, 50]] });
  widenForParking([rue, two], [], 'right');
  const { junctions } = prepareRoads([rue, two], 'right');
  const g = laneGraph([rue, two], junctions);
  const one = g.edges.find(e => e.r === rue);
  assert.ok(Math.abs(one.offs[0] + PARK / 2) < 1e-9); // left of travel: away from the cars on the right
  const [fwd, back] = [1, -1].map(d => g.edges.find(e => e.r === two && (e.g[0][0] < e.g.at(-1)[0]) === (d > 0)));
  // the strip is on the left: both lanes move right of the way by PARK/2, so forward traffic keeps further right
  assert.ok(Math.abs(fwd.offs[0] - back.offs[0] - PARK) < 1e-9);
});

test('painted bike lanes from their tags', () => {
  assert.deepEqual(bikeSides({ 'cycleway:right': 'lane' }), [false, true]);
  assert.deepEqual(bikeSides({ 'cycleway:both': 'lane', 'cycleway:left': 'no' }), [false, true]);
  assert.equal(bikeSides({ 'cycleway:right': 'track' }), null); // a kerb-separated track isn't a painted lane
  assert.equal(bikeSides({ 'cycleway:both': 'separate' }), null);
  assert.deepEqual(bikeSides({ cycleway: 'lane' }), [true, true]);
  assert.deepEqual(bikeSides({ cycleway: 'lane' }, true, 'left'), [true, false]); // one-way: the driving side's kerb
  assert.deepEqual(bikeSides({ 'cycleway:left': 'lane', 'oneway:bicycle': 'no' }, true), ['back', false]); // Paris: bikes both ways
  assert.deepEqual(bikeSides({ 'cycleway:left': 'lane', 'cycleway:left:oneway': '-1' }), ['back', false]);
  assert.deepEqual(bikeSides({ cycleway: 'opposite_lane' }, true), ['back', false]); // the contraflow lane: the far kerb
  assert.equal(bikeSides({}), null);
});

test('a bike lane sits between the parked cars and the traffic', () => {
  const r = street({ oneway: 'yes', 'cycleway:right': 'lane', 'parking:right': 'lane' }, { hw: 4.5 });
  widenForParking([r], [], 'right');
  assert.deepEqual(r.bike.sides, [false, true]); assert.deepEqual(r.park.sides, [false, true]);
  const L = laneLayout(r, 'right');
  assert.ok(Math.abs(L.shift + (PARK + BIKE) / 2) < 1e-9);
  assert.ok(Math.abs(L.shift + L.edge + BIKE + PARK - (r.hw - 0.35)) < 1e-9); // lanes, bike lane, parked cars, gutter: kerb to kerb
  const mapped = street({ width: '7', 'cycleway:both': 'lane' }); // 7 m kerb to kerb: two lanes don't fit beside two bike lanes
  widenForParking([mapped], []);
  assert.equal(mapped.bike, undefined);
  const wide = street({ 'cycleway:both': 'lane' }, { hw: 3.5 }); // untagged width with room either side: widened for them
  widenForParking([wide], []);
  assert.deepEqual(wide.bike.sides, [true, true]); assert.equal(wide.hw, 3.5 + BIKE + PARK);
});

test('bike symbols lie in the bike lane, pointing the way it runs', () => {
  const r = street({ oneway: 'yes', 'cycleway:left': 'opposite_lane', 'cycleway:right': 'lane' }, { hw: 4 });
  widenForParking([r], [], 'right'); prepareRoads([r], 'right');
  const L = r.lanes, marks = bikeMarks([r]);
  assert.ok(marks.length > 40);
  for (const side of [-1, 1]) {
    const mine = marks.filter(m => Math.sign(m[1] - L.shift) === side), lo = side > 0 ? L.shift + L.edge : -r.hw, hi = side > 0 ? r.hw : L.shift - L.edge;
    assert.ok(mine.length && mine.every(m => m[1] >= lo - 1e-6 && m[1] <= hi + 1e-6 && m[3] >= lo - 1e-6 && m[3] <= hi + 1e-6));
    const arrow = mine.find(m => m[4] === 0.12 && Math.abs(m[1] - m[3]) < 1e-9); // the arrow's shaft, along the street
    assert.ok(Math.sign(arrow[2] - arrow[0]) === (side > 0 ? 1 : -1)); // with the traffic on the right, the contraflow lane on the left against it
  }
});
