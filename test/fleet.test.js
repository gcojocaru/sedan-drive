import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLEET, fleetType } from '../fleet.js';

test('the street fleet mixes its styles by share: mostly cars, some vans, a few taxis', () => {
  assert.ok(Math.abs(FLEET.reduce((s, f) => s + f.share, 0) - 1) < 1e-9);
  const count = FLEET.map(() => 0), N = 5000;
  for (let id = 1; id <= N; id++) count[fleetType(id)]++;
  FLEET.forEach((f, i) => assert.ok(Math.abs(count[i] / N - f.share) < 0.02, `${f.name}: ${count[i] / N}`));
  for (const n of [0, -3, 7919 * 12, NaN, undefined]) assert.ok(fleetType(n) >= 0 && fleetType(n) < FLEET.length);
});

test('a few cars in a row are already a mix, and every style fits the shared footprint', () => {
  for (let start = 1; start < 200; start += 10) assert.ok(new Set([0, 1, 2, 3, 4, 5, 6, 7].map(k => fleetType(start + k))).size >= 3);
  for (const f of FLEET) {
    assert.ok(f.rear <= -1.9 && f.rear >= -2.25, f.name);
    assert.ok(f.backGlass >= f.rear && f.roofBack >= f.backGlass && f.roofFront > f.roofBack && f.roof > f.belt, f.name);
    for (const [a, b] of f.windows) assert.ok(a >= 0 && a < b && b <= 1, f.name);
  }
  const van = FLEET.find(f => f.name === 'van'), taxi = FLEET.find(f => f.name === 'taxi');
  assert.ok(van.roof > 1.8 && van.windows.length === 1, 'a tall van with only its cab door glazed');
  assert.ok(taxi.sign && taxi.share < van.share);
});
