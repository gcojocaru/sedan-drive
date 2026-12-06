import test from 'node:test';
import assert from 'node:assert/strict';
import { lampKind, mappedLamps, nearLamp, LAMP_H, NEAR } from '../lamp-posts.js';

test('what the tags say about a lamp', () => {
  assert.deepEqual(lampKind({}), { wall: false, size: 1, tint: 'warm' });
  assert.equal(lampKind({ support: 'wall_mounted' }).wall, true);
  assert.equal(lampKind({ lamp_mount: 'wall' }).size, 0.7); // a bracket on a wall sits lower than a post's head
  assert.equal(lampKind({ height: '10' }).size, 10 / LAMP_H);
  assert.equal(lampKind({ height: '60' }).size, 1);
  assert.equal(lampKind({ support: 'suspended' }), null); // hung over the street: nothing to stand on
  assert.equal(lampKind({ lamp_mount: 'suspension_wire' }), null);
  assert.equal(lampKind({ lamp_type: 'LED' }).tint, 'white');
  assert.equal(lampKind({ 'light:colour': 'orange' }).tint, 'orange');
  assert.equal(lampKind({ 'light:method': 'high_pressure_sodium' }).tint, 'orange');
});

test('mapped lamps reach over the nearest street, and keep the spaced ones away', () => {
  const road = { g: [[0, 0], [100, 0]], hw: 4, t: {} }, bridge = { g: [[0, 200], [100, 200]], hw: 4, t: { bridge: 'yes' } };
  const pts = [{ p: [30, 6], t: {} }, { p: [60, -7], t: { support: 'wall_mounted' } }, { p: [50, 50], t: {} }, { p: [70, 203], t: {} }, { p: [80, 6], t: { support: 'suspended' } }, { p: [90, 6], t: {} }];
  const lamps = mappedLamps(pts, [road, bridge], (x, z, wall) => x !== 90);
  assert.equal(lamps.length, 4); // not the hung one, nor the one where it may not stand
  const [a, b, park, deck] = lamps;
  assert.deepEqual([a[2], a[3]], [0, -1]); // arm over the street, across it
  assert.deepEqual([b[2], b[3], b[5], b[6]], [0, 1, true, 0.7]);
  assert.deepEqual([park[2], park[3]], [1, 0]); // nothing within 25 m: any way
  assert.equal(deck[4], Infinity); // stands on the bridge's deck
  const near = nearLamp(lamps);
  assert.ok(near(30, -6) && near(30 + NEAR - 1, 6) && !near(30, 40) && !near(10, -15));
});
