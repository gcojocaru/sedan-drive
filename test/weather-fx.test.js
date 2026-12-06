import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirtStep, beamHaze, steamOf, steams, steamFrom } from '../weather-fx.js';

const drive = (d, s, ride) => { for (let t = 0; t < s; t += 0.1) d = dirtStep(d, 0.1, ride); return d; };

test('the car gets dirty off the road and in slush, only a little from spray, and rain washes it', () => {
  assert.equal(drive(0, 60, { v: 15 }), 0, 'a dry road leaves it clean');
  assert.equal(drive(0.4, 60, { v: 0, rough: true }), 0.4, 'standing still changes nothing');
  const mud = drive(0, 20, { v: 10, rough: true }); assert.ok(mud > 0.8 && mud <= 1, `${mud} after 200 m off the road`);
  const slush = drive(0, 60, { v: 12, snow: 1 }); assert.ok(slush > 0.6 && slush <= 0.8, `${slush} after slush`);
  const spray = drive(0, 300, { v: 15, wet: 1 }); assert.ok(spray > 0.2 && spray <= 0.3, `${spray} from spray`);
  assert.equal(drive(0.5, 30, { v: 15, wet: 1 }), drive(0.5, 30, { v: 15 }), 'spray never adds to a dirtier car');
  const washed = drive(0.9, 120, { v: 0, rain: 1 }); assert.ok(washed < 0.25, `${washed} after two minutes of rain`);
  assert.ok(drive(0.9, 60, { v: 0, rain: 0.3 }) > washed);
  assert.equal(dirtStep(0.5, 1), 0.5);
});

test('beams show in fog and falling rain or snow, more the darker it is, and not on a clear night', () => {
  assert.equal(beamHaze('clear', 0, true), 0);
  assert.equal(beamHaze('fog', 0, true), 1);
  assert.ok(beamHaze('rain', 0.7, true) > beamHaze('rain', 0.7, false, true) && beamHaze('rain', 0.7, false, true) > 0);
  assert.equal(beamHaze('rain', 0.7, false, false), 0, 'not by day in rain');
  assert.ok(beamHaze('fog', 0, false) > 0 && beamHaze('fog', 0, false) < 0.2, 'faintly by day in fog');
  assert.ok(beamHaze('snow', 1, true) > beamHaze('overcast', 0, true));
  for (const k of ['clear', 'partly', 'overcast', 'fog', 'rain', 'snow', 'storm']) for (const a of [0, 0.5, 1, 3]) { const h = beamHaze(k, a, true); assert.ok(h >= 0 && h <= 1); }
});

test('manholes steam below 5 °C, about one in three, the nearest first', () => {
  assert.equal(steamOf({ temp: 12 }), 0); assert.equal(steamOf({ temp: 5 }), 0);
  assert.equal(steamOf({ temp: 0 }), 0.5); assert.equal(steamOf({ temp: -20 }), 1);
  assert.equal(steamOf({ kind: 'snow' }), 0.8); assert.equal(steamOf({ kind: 'rain' }), 0); assert.equal(steamOf(null), 0);
  const holes = []; for (let i = 0; i < 2000; i++) holes.push([(i % 50) * 37.3 - 900, Math.floor(i / 50) * 41.7 - 800, 0]);
  const share = holes.filter(steams).length / holes.length; assert.ok(share > 0.25 && share < 0.45, `${share}`);
  const near = steamFrom(holes, 0, 0, 70, 6);
  assert.ok(near.length > 0 && near.length <= 6 && near.every(steams));
  const d = near.map(([x, z]) => Math.hypot(x, z)); assert.ok(d.every((v, i) => v < 70 && (!i || v >= d[i - 1])));
  assert.deepEqual(steamFrom(holes, 0, 0, 70, 6), near);
});
