import test from 'node:test';
import assert from 'node:assert/strict';
import { gearbox, rpmAt, settledGear, engineDrag, GEARS, IDLE, REDLINE } from '../gearbox.js';

// drive the gearbox alone: v grows by accel(st) m/s² each 1/60 s step
function run(st, thr, seconds, accel) { const out = []; for (let i = 0; i < seconds * 60; i++) { const share = gearbox(st, thr, 1 / 60); st.v = Math.max(0, st.v + accel(st, share) / 60); out.push({ gear: st.gear, rpm: st.rpm, share, v: st.v }); } return out; }

test('flat out it changes up through every gear late, the revs dropping at each change, never past the red line', () => {
  const log = run({ v: 0 }, 1, 30, (st, share) => 6 * share * Math.max(0, 1 - st.v / 60));
  const ups = log.filter((p, i) => i && p.gear > log[i - 1].gear);
  assert.deepEqual(ups.map(p => p.gear), [2, 3, 4, 5]);
  for (const p of ups) { const before = log[log.indexOf(p) - 1]; assert.ok(before.rpm > 5000 && p.rpm < before.rpm, before.rpm + ' → ' + p.rpm); }
  assert.ok(log.every(p => p.rpm <= REDLINE && p.rpm >= IDLE));
  assert.ok(log.some(p => p.share < 0.5), 'the drive dips while it shifts');
});

test('gently it changes up early, and pulling away the revs flare before the wheels catch up', () => {
  const log = run({ v: 0 }, 0.3, 20, (st, share) => 2 * share * Math.max(0, 1 - st.v / 25));
  const first = log.findIndex((p, i) => i && p.gear > log[i - 1].gear);
  assert.ok(log[first - 1].rpm < 3400, 'first change at ' + log[first - 1].rpm);
  const flare = run({ v: 0 }, 1, 0.8, () => 1).at(-1);
  assert.ok(flare.rpm > rpmAt(flare.v, 1) + 300, 'the converter lets the engine run ahead: ' + flare.rpm);
});

test('slowing down it changes down gear by gear to first, then idles', () => {
  const st = { v: 25 }; run(st, 0, 0.1, () => 0); assert.equal(st.gear, settledGear(25));
  const log = run(st, 0, 6, () => -4.5);
  const gears = log.map(p => p.gear).filter((g, i, a) => !i || g !== a[i - 1]);
  assert.ok(gears.every((g, i) => !i || g === gears[i - 1] - 1), 'one at a time: ' + gears);
  assert.equal(log.at(-1).gear, 1); assert.ok(Math.abs(log.at(-1).rpm - IDLE) < 5);
});

test('flooring it at a steady speed kicks down a gear or two', () => {
  const st = { v: 16 }; run(st, 0.2, 2, () => 0); const cruising = st.gear;
  run(st, 1, 1, (st, share) => 3 * share);
  assert.ok(st.gear <= cruising - 1, cruising + ' → ' + st.gear);
});

test('flat out but no longer gaining speed it changes up, so it does not sit at high revs', () => {
  const st = { v: 0 }; run(st, 1, 4, (st, share) => st.v < 18.5 ? 6 * share : 0); // pulls to 67 km/h, then holds it
  const held = run(st, 1, 4, () => 0).at(-1);
  assert.ok(held.gear >= 3 && held.rpm < 3600, 'gear ' + held.gear + ' at ' + held.rpm);
});

test('reverse turns the engine by the reverse gear; the engine brakes harder in first than in fifth', () => {
  const st = { v: -4 }; gearbox(st, 0, 1 / 60); assert.equal(st.gear, -1);
  assert.ok(engineDrag({ gear: 1, rpm: 3000 }) > 3 * engineDrag({ gear: 5, rpm: 3000 }));
  assert.equal(engineDrag({ gear: -1, rpm: 3000 }), 0);
  assert.equal(GEARS.length, 5);
});
