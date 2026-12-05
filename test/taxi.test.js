import test from 'node:test';
import assert from 'node:assert/strict';
import { TAXI_UNLOCK, taxiRide, planTaxi, taxiStops } from '../taxi.js';
import { laneGraph } from '../traffic.js';
import { prepareRoads } from '../road-layout.js';

const plan = { pickup: { x: 0, z: 0 }, destination: { x: 100, z: 0, name: 'Oak Street' }, trip: { len: 100 } };
const car = (x, v = 0, more = {}) => ({ pos: { x, z: 0 }, v, acc: 0, brake: 0, steer: 0, ...more });

test('taxi fares use reachable named streets and put the waiting passenger outside the kerbside lane', () => {
  const r = { g: [[-150,0],[180,0]], hw: 3, type: 'residential', name: 'Oak Street', t: { oneway: 'yes', lanes: '1' } };
  prepareRoads([r], 1);
  const graph = laneGraph([r], [], 250), stops = taxiStops(graph, () => false);
  assert.ok(stops.length >= 6 && stops.every(p => Math.abs(p.pz) > r.hw && Math.abs(p.z) < r.hw));
  const state = { pos: { x: -120, z: 0 }, h: 0 };
  const route = planTaxi(graph, stops, state, () => 0);
  assert.ok(route.destination.x > route.pickup.x && route.trip.len >= 60);
  assert.equal(planTaxi(graph, stops.map(p => ({ ...p, name: '' })), state), null);
  assert.deepEqual(taxiStops(graph, () => true), []);
  assert.equal(TAXI_UNLOCK, 12);
});

test('board and unload only after a continuous stationary curb stop, then pay once', () => {
  const ride = taxiRide(plan, 'fare-1');
  ride.update(car(0), 1);
  ride.update(car(0, 2), 1, 20);
  ride.update(car(0), 0.5);
  assert.equal(ride.aboard, false);
  ride.update(car(0), 1);
  assert.ok(ride.aboard);
  assert.equal(ride.satisfaction, 100);
  assert.equal(ride.update(car(80), 2), null);
  const receipt = ride.update(car(100), 1.5);
  assert.equal(receipt.tip, Math.round(receipt.base * 0.4));
  assert.equal(receipt.total, receipt.base + receipt.tip);
  assert.equal(receipt.to, plan.destination.name);
  assert.equal(ride.target, null);
  assert.equal(ride.update(car(100), 2), null);
});

test('the displayed percentage determines the comfort tip and sustained maneuvers are frame-rate independent', () => {
  function simulate(fps) {
    const ride = taxiRide(plan, 'fare-2');
    ride.update(car(0), 1.5);
    for (let i = 0; i < fps; i++) ride.update(car(40, 14, { brake: 1, acc: -9 }), 1 / fps);
    assert.equal(ride.reason, 'Hard braking');
    const braking = ride.satisfaction;
    for (let i = 0; i < fps; i++) ride.update(car(60, 10, { steer: 0.2 }), 1 / fps);
    assert.ok(ride.satisfaction < braking);
    assert.equal(ride.reason, 'Sharp turn');
    ride.update(car(70), 0.01, 8); assert.equal(ride.reason, 'Collision');
    const shown = ride.satisfaction, receipt = ride.update(car(100), 1.5);
    assert.ok(shown > 0 && shown < 100 && receipt.tip < Math.round(receipt.base * 0.4));
    assert.equal(receipt.tip, Math.round(Math.round(receipt.base * 0.4) * shown / 100));
    return shown;
  }
  assert.equal(simulate(30), simulate(120));
  const fresh = taxiRide(plan, 'fare-3'); fresh.update(car(0), 1.5);
  fresh.update(car(40), 0.02, 100); assert.equal(fresh.satisfaction, 0);
  assert.equal(fresh.update(car(100), 1.5).tip, 0);
});
