import test from 'node:test';
import assert from 'node:assert/strict';
import { areaProps, sportOf } from '../area-props.js';
import { planFurniture, furnitureKind, restSpots } from '../street-furniture.js';

const rect = (x, z, w, d) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d], [x, z]];
const area = (t, outer) => ({ kind: 'x', t, outer, holes: [] });
const collect = () => { const out = []; return { out, add: o => (out.push(o), true) }; };
const local = (o, p) => { const dx = o.x - p.x, dz = o.z - p.z; return [dx * Math.cos(p.h) - dz * Math.sin(p.h), dx * Math.sin(p.h) + dz * Math.cos(p.h)]; }; // (along the pitch, across it)

test('a football pitch gets its markings and a goal at each end, mouths facing in; courts get hoops or a net', () => {
  const { out, add } = collect();
  const [pitch] = areaProps([area({ leisure: 'pitch', sport: 'soccer' }, rect(0, 0, 100, 60))], () => true, add);
  assert.deepEqual([pitch.sport, Math.round(pitch.l), Math.round(pitch.w)], ['soccer', 50, 30]);
  assert.deepEqual(out.map(o => o.kind), ['goal', 'goal']);
  for (const g of out) {
    const [u, v] = local(g, pitch); assert.ok(Math.abs(Math.abs(u) - 49) < 1 && Math.abs(v) < 1e-6, 'on the goal line, in the middle');
    // the net is behind (the goal's local +z: (sin h, cos h)), away from the pitch's middle
    assert.ok((Math.sin(g.h) * (g.x - pitch.x) + Math.cos(g.h) * (g.z - pitch.z)) > 0);
  }
  const hoops = collect(); areaProps([area({ leisure: 'pitch', sport: 'basketball' }, rect(0, 0, 28, 15))], () => true, hoops.add);
  assert.deepEqual(hoops.out.map(o => o.kind), ['hoop', 'hoop']);
  const net = collect(); areaProps([area({ leisure: 'pitch', sport: 'tennis;padel' }, rect(0, 0, 36, 18))], () => true, net.add);
  assert.deepEqual(net.out.map(o => o.kind), ['net']);
  assert.equal(sportOf({ sport: 'football' }), 'soccer'); assert.equal(sportOf({}), 'other');
  assert.equal(areaProps([area({ leisure: 'pitch' }, rect(0, 0, 30, 6))], () => true, add).length, 0, 'too narrow to mark');
});

test('playgrounds, markets and cemeteries are furnished inside their outline and on clear ground only', () => {
  const ring = rect(0, 0, 40, 30), within = o => o.x > 1 && o.x < 39 && o.z > 1 && o.z < 29;
  for (const [t, kinds] of [[{ leisure: 'playground' }, ['swing', 'slide', 'climber']], [{ amenity: 'marketplace' }, ['stall']], [{ landuse: 'cemetery' }, ['headstone', 'cross']]]) {
    const { out, add } = collect();
    areaProps([area(t, ring)], (x) => x < 30, add);
    assert.ok(out.length > 3, t + ' furnished');
    assert.ok(out.every(o => kinds.includes(o.kind) && within(o) && o.x < 30), JSON.stringify(t));
    const again = collect(); areaProps([area(t, ring)], (x) => x < 30, again.add);
    assert.deepEqual(again.out, out, 'the same every visit');
  }
});

test('mapped street objects, a stop with a shelter and restaurant terraces', () => {
  assert.equal(furnitureKind({ amenity: 'fountain' }), 'fountain');
  assert.equal(furnitureKind({ amenity: 'waste_basket' }), 'bin');
  assert.equal(furnitureKind({ amenity: 'post_box' }), 'post_box');
  assert.equal(furnitureKind({ amenity: 'bicycle_parking', bicycle_parking: 'stands' }), 'bike_rack');
  assert.equal(furnitureKind({ amenity: 'bicycle_parking', bicycle_parking: 'building' }), null);
  assert.equal(furnitureKind({ tourism: 'artwork', artwork_type: 'statue' }), 'statue');
  assert.equal(furnitureKind({ tourism: 'artwork', artwork_type: 'mural' }), null);
  assert.equal(furnitureKind({ amenity: 'restaurant' }), 'cafe');
  assert.equal(furnitureKind({ amenity: 'pub', outdoor_seating: 'no' }), null);
  const roadAt = (x, z) => ({ drv: { ax: -100, az: 0, dx: 200, dz: 0, l2: 4e4, hw: 3.5, r: { lanes: { side: 1 } } }, de: Math.abs(z) - 3.5 });
  const { objects } = planFurniture([{ kind: 'bus_stop', t: { highway: 'bus_stop', shelter: 'yes' }, point: [0, 4.5] }], [], roadAt, () => true);
  const shelter = objects.find(o => o.kind === 'shelter');
  assert.ok(shelter && shelter.z > 5 && Math.abs(shelter.x) > 2, 'beside the pole, back from the kerb');
  for (const s of restSpots([shelter])) assert.ok(s.sit && Math.cos(s.face) * 0 - Math.sin(s.face) * (0 - s.z) > 0, 'its bench faces the street');
});
