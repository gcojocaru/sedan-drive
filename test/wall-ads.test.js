import test from 'node:test';
import assert from 'node:assert/strict';
import { gableAds, civicFlags, flagCode } from '../wall-ads.js';
import { furnitureKind } from '../street-furniture.js';

// two terraced blocks sharing the wall x = 10, from z = 0 to 12: the left one 25 m tall, the right one 10 m
const box = (x0, x1, z0, z1, h, extra = {}) => ({ ring: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], pw: [false, false, false, false], h, e: h, g: 0, t: {}, ...extra });
const left = box(0, 10, 0, 12, 25), right = box(10, 20, 0, 12, 10);
left.pw[1] = true; right.pw[3] = true;

test('a painted ad goes on the bare gable above the lower neighbour, facing it', () => {
  const ads = gableAds([left, right], () => 0);
  assert.equal(ads.length, 1);
  const [a] = ads;
  assert.ok(a.y0 >= 10.8 && a.y1 <= 24.2 && a.y1 - a.y0 >= 4, 'between the neighbour\'s roof and the eave');
  assert.ok(Math.abs(a.ax - 10) < 1e-9 && Math.abs(a.bx - 10) < 1e-9, 'on the shared wall');
  assert.deepEqual([a.nx, a.nz], [1, -0]);
  assert.ok(Math.hypot(a.bx - a.ax, a.bz - a.az) <= 12 - 1.2 + 1e-9);
});

test('no ad where neighbours are as tall, or by the roll of the dice', () => {
  assert.equal(gableAds([left, { ...right, h: 23 }], () => 0).length, 0);
  assert.equal(gableAds([left, right], () => 0.9).length, 0);
});

const street = (x, z) => ({ drv: {}, de: Math.max(0, -z - 2) }); // a street along z < -2

test('a town hall flies its country\'s flag and the EU\'s over the street, an embassy its own', () => {
  const hall = box(0, 20, 0, 15, 18, { t: { amenity: 'townhall' } });
  const flags = civicFlags([hall], [], street, 'FR');
  assert.deepEqual(flags.map(f => f.flag), ['FR', 'EU']);
  assert.ok(flags.every(f => f.z === 0 && f.nz === -1 && f.y === 7.5));
  assert.deepEqual(civicFlags([hall], [], street, 'CH').map(f => f.flag), ['CH']);
  const house = box(30, 45, 0, 12, 12);
  const embassy = { t: { office: 'diplomatic', country: 'de' }, point: [35, 5] };
  assert.deepEqual(civicFlags([house], [embassy], street, 'FR').map(f => f.flag), ['DE']);
  assert.equal(civicFlags([house], [{ t: { office: 'diplomatic' }, point: [35, 5] }], street, 'FR').length, 0, 'no country, no flag');
  assert.equal(civicFlags([house], [embassy], () => ({ drv: null, de: 99 }), 'FR').length, 0, 'no street in sight');
});

test('flag codes and the new furniture', () => {
  assert.equal(flagCode('de;eu'), 'DE'); assert.equal(flagCode('Germany'), null); assert.equal(flagCode(undefined), null);
  assert.equal(furnitureKind({ advertising: 'column' }), 'ad_column');
  assert.equal(furnitureKind({ advertising: 'poster_box', man_made: 'flagpole' }), 'poster_box');
  assert.equal(furnitureKind({ advertising: 'screen' }), null);
  assert.equal(furnitureKind({ amenity: 'drinking_water', fountain: 'wallace' }), 'wallace');
  assert.equal(furnitureKind({ amenity: 'drinking_water', name: 'Fontaine Wallace' }), 'wallace');
  assert.equal(furnitureKind({ amenity: 'drinking_water', man_made: 'water_tap' }), null);
  assert.equal(furnitureKind({ man_made: 'flagpole' }), 'flagpole');
  assert.equal(furnitureKind({ amenity: 'townhall' }), 'civic');
});
