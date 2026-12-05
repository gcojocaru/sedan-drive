import test from 'node:test';
import assert from 'node:assert/strict';
import { toShared, fromShared, yawQuat, yawOf, encodeState, decodeServer, remoteCars, visualCorrectionLimit, carLink, closing, designOf, lookOf, validUsername, BRAKING, RACING, STARTING, raceFlags, raceIn, softBump } from '../multiplayer.js';
import { carAt } from '../traffic.js';
import { bodyHit, step } from '../drive-core.js';
import { regionAround, toLocal, toLatLon } from '../area-tiles.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + ' ≠ ' + b);
// a v3 snapshot as the server writes it: u8 3, u32 tick, then per car u32 id, u16 design, u8 name length, UTF-8
// username, f64 x y z, f32 quaternion, f32 velocity x y z, u8 flags
function snapshot(tick, cars) {
  const encoder = new TextEncoder(), names = cars.map(c => encoder.encode(c.username ?? 'Driver ' + c.id));
  const v = new DataView(new ArrayBuffer(5 + cars.reduce((n, _, i) => n + 60 + names[i].length, 0))); v.setUint8(0, 3); v.setUint32(1, tick, true);
  let o = 5; cars.forEach((c, k) => { const name = names[k], state = o + 7 + name.length; v.setUint32(o, c.id, true); v.setUint16(o + 4, c.design, true); v.setUint8(o + 6, name.length); new Uint8Array(v.buffer).set(name, o + 7);
    c.position.forEach((n, i) => v.setFloat64(state + 8 * i, n, true)); c.rotation.forEach((n, i) => v.setFloat32(state + 24 + 4 * i, n, true));
    (c.velocity ?? [0, 0, 0]).forEach((n, i) => v.setFloat32(state + 40 + 4 * i, n, true)); v.setUint8(state + 52, c.flags ?? 0); o = state + 53; });
  return v.buffer;
}
const welcome = id => { const v = new DataView(new ArrayBuffer(5)); v.setUint8(0, 1); v.setUint32(1, id, true); return v.buffer; };

test('the shared frame: a place goes there and back, east is +x, south is +z, and headings keep their meaning', () => {
  for (const [lat, lon] of [[48.8738, 2.295], [-33.86, 151.21], [47.02, 28.83], [0, 0]]) { const p = fromShared(...toShared(lat, lon)); near(p.lat, lat, 1e-9); near(p.lon, lon, 1e-9); }
  const [x, z] = toShared(48, 2), [xe] = toShared(48, 2.001), [, zs] = toShared(47.999, 2);
  assert.ok(xe > x && zs > z);
  // two players in different regions of the same city agree on where a car is, to a centimetre
  const A = regionAround(48.8738, 2.295), B = regionAround(48.88, 2.31), at = toLatLon(A, 120, -340), there = fromShared(...toShared(at.lat, at.lon)), inB = toLocal(B, there.lat, there.lon), back = toLatLon(B, inB.x, inB.z);
  near(back.lat, at.lat, 1e-7); near(back.lon, at.lon, 1e-7);
});

test('a heading survives the quaternion', () => { for (const h of [0, 0.4, 1.57, 3.1, -2.2]) near(yawOf(yawQuat(h)), h); });

test('the v3 wire: JOIN carries a username and MOVE carries state, little-endian, as the server reads them', () => {
  const state = { position: [1250.5, 0.2, -830], rotation: [0, 0, 0, 1], velocity: [12.5, 0, -3], flags: BRAKING }, j = new DataView(encodeState(4, state, 1, 'Alice')), m = new DataView(encodeState(2, state));
  assert.equal(j.byteLength, 62); assert.equal(m.byteLength, 54);
  assert.equal(j.getUint8(0), 4); assert.equal(j.getUint16(1, true), 1); assert.equal(j.getUint8(3), 5); assert.equal(new TextDecoder().decode(new Uint8Array(j.buffer, 4, 5)), 'Alice');
  assert.equal(j.getFloat64(9, true), 1250.5); assert.equal(j.getFloat64(25, true), -830); assert.equal(j.getFloat32(45, true), 1);
  assert.equal(j.getFloat32(49, true), 12.5); assert.equal(j.getFloat32(57, true), -3); assert.equal(j.getUint8(61), 1);
  assert.equal(m.getUint8(0), 2); assert.equal(m.getFloat64(1, true), 1250.5); assert.equal(m.getFloat32(37, true), 1); assert.equal(m.getFloat32(41, true), 12.5); assert.equal(m.getUint8(53), 1);
  const still = new DataView(encodeState(2, { position: [0, 0, 0], rotation: [0, 0, 0, 1] })); assert.equal(still.getFloat32(41, true), 0); assert.equal(still.getUint8(53), 0);
  assert.throws(() => encodeState(2, { position: [NaN, 0, 0], rotation: [0, 0, 0, 1] })); assert.throws(() => encodeState(2, { ...state, velocity: [0, Infinity, 0] }));
  assert.ok(validUsername('Șofer')); assert.ok(!validUsername('')); assert.ok(!validUsername(' Driver')); assert.ok(!validUsername('a'.repeat(25)));
  assert.throws(() => encodeState(4, state, 1, ''));
});

test('the wire: WELCOME and SNAPSHOT decode, and anything else is refused', () => {
  assert.deepEqual(decodeServer(welcome(7)), { type: 1, id: 7 });
  const car = { id: 2, design: 1, username: 'Șofer', position: [20000000.125, 3, -4], rotation: [0, 0, 0, 1], velocity: [1.5, 0, -2], flags: 1 };
  assert.deepEqual(decodeServer(snapshot(9, [car])), { type: 3, tick: 9, cars: [car] });
  assert.deepEqual(decodeServer(snapshot(1, [])).cars, []);
  assert.equal(decodeServer(new ArrayBuffer(7)), null); assert.equal(decodeServer(new ArrayBuffer(2)), null); assert.equal(decodeServer(new ArrayBuffer(5 + 59)), null);
});

// one car's snapshot, at the equator (a shared metre is a real one there)
const one = (x, z, h, vel = [0, 0, 0], flags = 0, y = 0) => [{ id: 5, design: 0, username: 'Alice', position: [x, y, z], rotation: yawQuat(h), velocity: vel, flags }];
const here = (x, z) => ({ x, z });

test('race bits ride in the flags byte and change on the interpolated timeline', () => {
  const flags = raceFlags(17, true);
  assert.equal(flags & RACING, RACING); assert.equal(flags & STARTING, STARTING);
  assert.deepEqual(raceIn(flags), { id: 17, started: true });
  assert.deepEqual(raceIn(raceFlags(31)), { id: 31, started: false });
  assert.equal(raceIn(BRAKING), null, 'a car that is only braking is not racing');
  assert.equal(raceIn(raceFlags(99) | BRAKING).id, 31, 'the id is clamped to five bits');
  const state = { position: [1, 0, 2], rotation: [0, 0, 0, 1], velocity: [3, 0, 4], flags };
  assert.equal(new DataView(encodeState(2, state)).getUint8(53), flags);
  const [car] = decodeServer(snapshot(4, one(0, 0, 0, [0, 0, 0], flags))).cars;
  assert.equal(car.flags, flags);
  const R = remoteCars(); R.push(one(0, 0, 0, [0, 0, 0], flags), 0, 1);
  assert.equal(R.at(0, here)[0].flags, flags, 'and other cars keep them');
  R.push(one(0, 0, 0, [0, 0, 0], raceFlags(17)), 0.05, 2); // (a flag change is news, even standing still)
  assert.deepEqual(raceIn(R.at(0.1, here)[0].flags), { id: 17, started: true }, 'the render delay still shows the earlier state');
  assert.deepEqual(raceIn(R.at(0.151, here)[0].flags), { id: 17, started: false });
});

test('other cars are interpolated 100 ms behind the server timeline, independently of the render rate', () => {
  const R = remoteCars(); let worst = 0, c;
  for (let i = 0; i <= 40; i++) { // 10 m/s along +x, a snapshot every 50 ms, drawn at 60 fps
    R.push(one(i * 0.5, 0, 0, [10, 0, 0]), i * 0.05, i + 1);
    for (let f = 0; f < 3; f++) { const t = i * 0.05 + f / 60; [c] = R.at(t, here); if (i > 4) worst = Math.max(worst, Math.abs(c.x - 10 * (t - 0.1))); }
  }
  assert.ok(worst < 0.02, 'off by ' + worst); assert.ok(c.human && c.id >= 1e6); assert.equal(c.username, 'Alice'); assert.equal(c.v, 10);
  assert.ok(c.s > 15 && c.s < 21, 'driven ' + c.s); assert.equal(R.at(2.05, here)[0], c, 'the same object each time');
  R.push([], 2.1, 42); assert.equal(R.at(2.2, here).length, 0, 'gone when a current snapshot leaves it out');
});

function interrupted(kmh, gap) {
  const R = remoteCars(), v = kmh / 3.6; let tick = 1;
  for (let n = 0; n <= 10; n++) { const t = n * 0.05; R.push(one(v * t, 0, 0, [v, 0, 0]), t, tick++); R.at(t, here); }
  const resume = 0.5 + gap;
  for (let t = 0.5 + 1 / 60; t < resume; t += 1 / 60) R.at(t, here);
  const before = R.at(resume, here)[0].x;
  tick += Math.round(gap / 0.05) - 1;
  R.push(one(v * resume, 0, 0, [v, 0, 0]), resume, tick);
  const car = R.at(resume, here)[0];
  return { R, car, before, resume, v, tick };
}

test('visual correction distance is bounded and scales with real speed', () => {
  assert.equal(visualCorrectionLimit(0), 8); assert.equal(visualCorrectionLimit(50 / 3.6), 8);
  near(visualCorrectionLimit(100 / 3.6), 100 / 9); near(visualCorrectionLimit(150 / 3.6), 50 / 3);
  near(visualCorrectionLimit(200 / 3.6), 200 / 9); assert.equal(visualCorrectionLimit(100), 25);
});

test('constant-speed recovery at 50–200 km/h smooths outages through 500 ms and conservatively snaps after one second', () => {
  for (const kmh of [50, 100, 150, 200]) for (const gap of [0.1, 0.25, 0.5, 1]) {
    const { car, before, resume, v } = interrupted(kmh, gap), jump = Math.abs(car.x - before);
    if (gap <= 0.5) near(jump, 0, 1e-6);
    else assert.ok(jump > 8, `${kmh} km/h, ${gap}s only jumped ${jump}`);
    near(car.collision.x, v * resume, 1e-6);
  }
});

test('moderate interruption recovery stays forward, bounded and converges under normal 20 Hz updates', () => {
  for (const kmh of [50, 100, 150, 200]) {
    const state = interrupted(kmh, 0.5), { R, resume, v } = state; let { tick } = state, next = resume + 0.05, prev = state.car.x, most = 0, car;
    for (let n = 1; n <= 36; n++) {
      const t = resume + n / 60;
      while (next <= t + 1e-9) { R.push(one(v * next, 0, 0, [v, 0, 0]), next, ++tick); next += 0.05; }
      [car] = R.at(t, here); const dx = car.x - prev; assert.ok(dx >= -1e-7, `${kmh} km/h moved backwards by ${dx}`); most = Math.max(most, dx); prev = car.x;
    }
    assert.ok(most <= v / 60 + 25 / 60 + 0.02, `${kmh} km/h corrected ${most} m in one frame`);
    near(car.x, v * (resume + 0.6 - 0.1), 0.08);
  }
});

test('a delayed burst preserves its tick spacing and adds one bounded correction, not cumulative jumps', () => {
  const v = 200 / 3.6, R = remoteCars(); let tick = 1;
  for (let n = 0; n <= 10; n++) { const t = n * 0.05; R.push(one(v * t, 0, 0, [v, 0, 0]), t, tick++); R.at(t, here); }
  for (let t = 0.5 + 1 / 60; t <= 1; t += 1 / 60) R.at(t, here);
  const before = R.at(1, here)[0].x;
  for (let n = 11; n <= 20; n++) R.push(one(v * n * 0.05, 0, 0, [v, 0, 0]), 1, tick++);
  let car = R.at(1, here)[0]; near(car.x, before, 1e-6);
  let prev = car.x, most = 0, next = 1.05;
  for (let n = 1; n <= 36; n++) {
    const t = 1 + n / 60;
    while (next <= t + 1e-9) { R.push(one(v * next, 0, 0, [v, 0, 0]), next, tick++); next += 0.05; }
    car = R.at(t, here)[0]; const dx = car.x - prev; assert.ok(dx >= -1e-7); most = Math.max(most, dx); prev = car.x;
  }
  assert.ok(most < v / 60 + 25 / 60 + 0.02, 'largest frame step ' + most); near(car.x, v * 1.5, 0.08);
});

const angleDelta = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
function lateChange(first, second, resumed) {
  const R = remoteCars(); R.push([first], 0, 1); R.push([second], 0.05, 2); R.at(0.05, here);
  for (let t = 0.05 + 1 / 60; t < 0.55; t += 1 / 60) R.at(t, here);
  const old = R.at(0.55, here)[0], before = { x: old.x, z: old.z, h: old.h };
  R.push([resumed], 0.55, 12); const car = R.at(0.55, here)[0];
  return { R, car, before };
}
const state = (x, z, h, velocity) => ({ id: 5, design: 0, username: 'Alice', position: [x, 0, z], rotation: yawQuat(h), velocity, flags: 0 });

test('late accelerating, braking and turning states recover without an arrival-frame jump', () => {
  const accelerating = lateChange(state(0, 0, 0, [10, 0, 0]), state(0.5, 0, 0, [10, 0, 0]), state(7.5, 0, 0, [20, 0, 0]));
  const braking = lateChange(state(0, 0, 0, [20, 0, 0]), state(1, 0, 0, [20, 0, 0]), state(6, 0, 0, [0, 0, 0]));
  const turning = lateChange(state(0, 0, 0, [20, 0, 0]), state(1, 0, 0, [20, 0, 0]), state(6, -4, Math.PI / 2, [0, 0, -20]));
  for (const s of [accelerating, braking, turning]) { near(s.car.x, s.before.x); near(s.car.z, s.before.z); near(s.car.h, s.before.h); }
  let prev = braking.car.x, back = 0;
  for (let n = 1; n <= 30; n++) { const x = braking.R.at(0.55 + n / 60, here)[0].x; back = Math.min(back, x - prev); prev = x; }
  assert.ok(back >= -10 / 60 - 0.01, 'braking recovery moved back ' + back + ' m in a frame');
  let h = turning.car.h;
  for (let n = 1; n <= 30; n++) { const next = turning.R.at(0.55 + n / 60, here)[0].h; assert.ok(Math.abs(angleDelta(h, next)) < 0.09); h = next; }
  assert.ok(h > 0.5, 'turn recovered to ' + h);
});

test('large discontinuities and identifiable respawns still snap immediately', () => {
  const R = remoteCars(); R.push(one(0, 0, 0), 0, 1); R.at(0, here);
  for (let t = 1 / 60; t < 0.55; t += 1 / 60) R.at(t, here);
  R.push(one(100, 30, 1.2), 0.55, 12); const car = R.at(0.55, here)[0];
  near(car.x, 100); near(car.z, 30); near(car.h, 1.2); near(car.collision.x, 100);
});

test('interruption correction is frame-rate independent', () => {
  const A = interrupted(200, 0.5), B = interrupted(200, 0.5), end = A.resume + 0.6;
  for (let t = A.resume + 1 / 240; t < end; t += 1 / 240) A.R.at(t, here);
  for (let t = B.resume + 1 / 30; t < end; t += 1 / 30) B.R.at(t, here);
  const a = A.R.at(end, here)[0], b = B.R.at(end, here)[0]; near(a.x, b.x, 0.01); near(a.h, b.h, 0.01);
});

test('correction thresholds use ground metres and both visual and collision poses reproject independently', () => {
  const run = lat => {
    const [, z0] = toShared(lat, 0), scale = Math.cos(lat * Math.PI / 180), project = (x, z) => ({ x: x * scale + 7, z: (z - z0) * scale - 3 });
    const R = remoteCars(); R.push(one(0, z0, 0, [50, 0, 0]), 0, 1); const before = R.at(0.5, project)[0].x;
    const predicted = 50 / scale * 0.25; R.push(one(predicted + 30, z0, 0, [50, 0, 0]), 0.5, 11);
    return { car: R.at(0.5, project)[0], before, scale };
  };
  const equator = run(0), north = run(60);
  assert.ok(equator.car.x - equator.before > 25, '30 real metres remains a teleport');
  near(north.car.x, north.before, 1e-6, '30 shared metres are 15 ground metres here');
  near(north.car.collision.x, (50 / north.scale * 0.25 + 30) * north.scale + 7);
  near(north.car.collision.z, -3);
});

test('the delayed visual pose never becomes the remote collision body', () => {
  const R = remoteCars();
  R.push(one(3.6, 0, 0, [10, 0, 0]), 0, 1);
  const [c] = R.at(0.2, here);
  near(c.x, 4.6); near(c.collision.x, 5.6);
  assert.equal(c.collision.active, true); assert.equal(c.collision.human, true);
  assert.ok(carAt([c], 2.36, 0), 'the delayed visual overlaps this local body probe');
  assert.equal(carAt([c.collision], 2.36, 0), null, 'the current collision pose leaves the local car clear');
  const drive = remote => {
    const st = { pos: { x: 0, z: 0 }, h: 0, v: 10, steer: 0, spin: 0, roll: 0, pitch: 0, slip: 0 };
    return step(st, { up: true }, 1 / 60, { vmax: 42, drag: 0.02, rough: false }, { power: 7.4, idle: 0.5, vtop: 50 },
      (x, z, h) => bodyHit(x, z, h, (wx, wz) => carAt([remote], wx, wz)) && 'traffic');
  };
  assert.equal(drive(c).blocked, true, 'the visual pose reproduces the local-car block');
  assert.equal(drive(c.collision).blocked, false, 'the current collision pose lets the same physics step accelerate');
  R.at(0.2, (x, z) => ({ x: x - 2, z: z + 3 }));
  near(c.x, 2.6); near(c.collision.x, 3.6); near(c.collision.z, 3);
});

test('other cars: after the interpolation delay a late packet is ridden out for a quarter second, then the car holds', () => {
  const R = remoteCars();
  R.push(one(0, 0, 0, [10, 0, 0]), 0, 1); R.at(0, here);
  for (let t = 1 / 60; t < 0.2; t += 1 / 60) R.at(t, here);
  const [c] = R.at(0.2, here); assert.ok(Math.abs(c.x - 1) < 0.02, 'at ' + c.x);
  R.push(one(0, 0, 0, [10, 0, 0]), 0.2, 5); // (the server repeating the same MOVE is not a new sample)
  assert.ok(R.at(0.2 + 1 / 60, here)[0].x > 1);
  let x; for (let t = 0.2; t < 3; t += 1 / 60) x = R.at(t, here)[0].x;
  assert.ok(Math.abs(x - 2.5) < 0.01, 'held at ' + x); assert.equal(R.at(3, here)[0].v, 0, 'and counts as stopped');
});

test('other cars: ticks remove arrival jitter, and a far jump is not driven through', () => {
  const R = remoteCars(); let c, prev = 0, least = 1, most = 0, i = 0;
  const late = k => (k * 7 % 5) * 0.005, due = k => k * 0.05 + late(k); // each server tick arrives up to 20 ms late
  for (let n = 0; n <= 120; n++) { // drawn at 60 fps: a frame takes the snapshots that have come in by then
    const t = n / 60; for (; i <= 40 && due(i) <= t; i++) R.push(one(i * 0.5, 0, 0, [10, 0, 0]), due(i), i + 1);
    [c] = R.at(t, here); if (n > 12) { least = Math.min(least, c.x - prev); most = Math.max(most, c.x - prev); } prev = c.x;
  }
  assert.ok(least > 0.15 && most < 0.18, 'steps from ' + least + ' to ' + most); // (10 m/s is 0.167 m a frame)
  assert.ok(Math.abs(c.x - 19) < 0.02, 'at ' + c.x);
  R.push(one(900, 0, 0), 3, 42); assert.equal(R.at(3, here)[0].x, 900);
  assert.equal(R.at(3, () => null).length, 0, 'a place outside the region is left out');
});

test('other cars: heading and height interpolate, then heading keeps turning past the buffer', () => {
  const R = remoteCars();
  R.push(one(0, 0, 3.0, [0, 0, 0], 0, 2), 0, 1); R.at(0, here); R.push(one(0, 0, -3.0, [0, 0, 0], BRAKING, 4), 0.05, 2);
  let [c] = R.at(0.125, here);
  assert.ok(Math.abs(c.h - Math.PI) < 0.01, 'heading ' + c.h); assert.ok(Math.abs(c.up - 3) < 0.01); assert.equal(c.braking, false);
  [c] = R.at(0.151, here); assert.equal(c.braking, true); assert.equal(c.up, 4);
  const S = remoteCars(); // a steady turn of 1 rad/s
  for (let i = 0; i <= 20; i++) { S.push(one(0, 0, i * 0.05), i * 0.05, i + 1); S.at(i * 0.05, here); S.at(i * 0.05 + 0.025, here); }
  assert.ok(Math.abs(S.at(1.14, here)[0].h - 1.04) < 0.02, 'heading ' + S.at(1.14, here)[0].h);
});

test('other cars: one that sends no velocity (an old client) still follows smoothly, a little behind', () => {
  const R = remoteCars(); let c, back = 0;
  for (let i = 0; i <= 40; i++) { R.push(one(i * 0.5, 0, 0), i * 0.05, i + 1); for (let f = 0; f < 3; f++) { const t = i * 0.05 + f / 60, x = c?.x ?? 0; [c] = R.at(t, here); back = Math.min(back, c.x - x); } }
  assert.ok(back >= 0, 'never backwards'); assert.ok(c.x > 19 && c.x < 19.5, 'at ' + c.x);
});

test('other cars: delayed bursts keep server spacing, and duplicate or obsolete ticks are ignored', () => {
  const R = remoteCars();
  R.push(one(0, 0, 0, [10, 0, 0]), 0, 100); R.at(0, here);
  R.push(one(0.5, 0, 0, [10, 0, 0]), 0.3, 101);
  R.push(one(1, 0, 0, [10, 0, 0]), 0.3, 102);
  near(R.at(0.3, here)[0].x, 2);
  R.push([], 0.31, 101); assert.equal(R.at(0.31, here).length, 1, 'an obsolete complete set cannot remove a current car');
  R.push(one(99, 0, 0), 0.32, 102); assert.ok(R.at(0.32, here)[0].x < 3, 'a duplicate tick cannot replace its state');
});

test('other cars: a late authoritative turn corrects smoothly without adding steady-state smoothing', () => {
  const R = remoteCars();
  R.push(one(0, 0, 0, [10, 0, 0]), 0, 1); R.push(one(0.5, 0, 0, [10, 0, 0]), 0.05, 2);
  near(R.at(0.3, here)[0].x, 2);
  R.push(one(1.8, 0, 0, [10, 0, 0]), 0.3, 3); // nominal time 0.1, but it arrived after render time 0.2
  near(R.at(0.3, here)[0].x, 2, 1e-5);
  const x = R.at(0.4, here)[0].x;
  assert.ok(x > 3.4 && x < 3.6, 'the 0.8 m correction decays over the existing 100 ms ease: ' + x);
});

test('other cars: tick wrap and a reconnect with a new tick epoch are accepted', () => {
  const R = remoteCars();
  R.push(one(0, 0, 0), 0, 0xfffffffe); R.push(one(0.5, 0, 0), 0.05, 0xffffffff); R.push(one(1, 0, 0), 0.1, 0);
  near(R.at(0.2, here)[0].x, 1);
  R.push([], 0.21, null); assert.equal(R.at(0.21, here).length, 0);
  R.push(one(5, 0, 0), 0.3, 7); assert.equal(R.at(0.3, here)[0].x, 5);
});

test('other cars: interpolation gives the same pose at the same time regardless of frame cadence', () => {
  const A = remoteCars(), B = remoteCars();
  for (const R of [A, B]) { R.push(one(0, 0, 3, [0, 0, 0], 0, 0), 0, 1); R.push(one(1, 0, -3, [0, 0, 0], 0, 4), 0.05, 2); }
  for (let t = 0; t < 0.125; t += 1 / 240) A.at(t, here);
  const a = A.at(0.125, here)[0], b = B.at(0.125, here)[0];
  near(a.x, b.x); near(a.up, b.up); near(a.h, b.h);
});

test('the connection: WELCOME, then JOIN, then MOVEs; the first snapshot means online; a dropped line is tried again', t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const made = [], seen = [], status = [];
  class Fake { constructor(url) { this.url = url; this.readyState = 1; this.bufferedAmount = 0; this.sent = []; made.push(this); } send(b) { this.sent.push(new DataView(b)); } close() { this.readyState = 3; this.onclose?.({}); } }
  let state = { position: [1, 0, 2], rotation: [0, 0, 0, 1] };
  const link = carLink({ url: 'wss://x/ws/v1', WebSocket: Fake, design: 1, getState: () => state, onCars: c => seen.push(c.length), onStatus: s => status.push(s) });
  const s = made[0]; assert.equal(s.url, 'wss://x/ws/v1'); assert.equal(s.sent.length, 0);
  s.onmessage({ data: welcome(42) }); assert.equal(link.id, 42); assert.equal(s.sent[0].getUint8(0), 4); assert.equal(s.sent[0].getUint16(1, true), 1);
  t.mock.timers.tick(150); assert.deepEqual(s.sent.slice(1).map(v => v.getUint8(0)), [2, 2, 2]);
  state = null; t.mock.timers.tick(50); assert.equal(s.sent.length, 5, 'with no new state the last one is sent again');
  s.bufferedAmount = 10; t.mock.timers.tick(100); assert.equal(s.sent.length, 5, 'nothing while the socket is behind');
  s.onmessage({ data: snapshot(1, [{ id: 3, design: 0, position: [0, 0, 0], rotation: [0, 0, 0, 1] }]) });
  assert.deepEqual(status, ['connecting', 'online']); assert.deepEqual(seen, [1]);
  s.close(); assert.deepEqual(seen, [1, 0]); assert.equal(link.status, 'offline');
  t.mock.timers.tick(1999); assert.equal(made.length, 1); t.mock.timers.tick(1); assert.equal(made.length, 2);
  link.close(); t.mock.timers.tick(60000); assert.equal(made.length, 2, 'closed for good');
});

test('a car in the way stops a move towards it, never one away from it', () => {
  const c = { x: 10, z: 0, h: 0 };
  assert.equal(closing(c, 0, 0, 1, 0), c); assert.equal(closing(c, 9, 0, 8, 0), null); assert.equal(closing(c, 10, 0, 10, 0.5), null);
  assert.equal(closing(null, 0, 0, 1, 0), null);
});

test('carAt: the body covers its length along its heading, which can be given for cars that carry none', () => {
  assert.ok(carAt([{ x: 0, z: 0, h: 0 }], 2, 0)); assert.equal(carAt([{ x: 0, z: 0, h: Math.PI / 2 }], 2, 0), null);
  assert.ok(carAt([{ x: 0, z: 0 }], 0, 2, Math.PI / 2)); assert.equal(carAt([{ x: 0, z: 0 }], 0, 2, 0), null);
});

test('the design number carries the car type and its paint, there and back', () => {
  assert.equal(designOf(false, 0), 0); assert.equal(designOf(true, 0), 1); assert.equal(designOf(0, 3), 24); assert.equal(designOf(1, 8), 65);
  assert.equal(designOf(true, -1), 1, 'an unknown paint is the factory one');
  assert.equal(designOf(7, 8), 71, 'the server’s DESIGN_COUNT has room to spare');
  for (const type of [0, 1, 2, 3, 4, 5, 6, 7]) for (let paint = 0; paint < 9; paint++) assert.deepEqual(lookOf(designOf(type, paint)), { type, paint });
});

test('the connection: a server that drops the line twice after the JOIN gets the plain design from then on', t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const made = [];
  class Fake { constructor() { this.readyState = 1; this.bufferedAmount = 0; this.sent = []; made.push(this); } send(b) { this.sent.push(new DataView(b)); } close() { this.readyState = 3; this.onclose?.({}); } }
  const link = carLink({ WebSocket: Fake, design: 17, plain: 1, getState: () => ({ position: [0, 0, 0], rotation: [0, 0, 0, 1] }), onCars() {} });
  const join = s => { s.onmessage({ data: welcome(1) }); return s.sent[0].getUint16(1, true); };
  assert.equal(join(made[0]), 17); made[0].close(); t.mock.timers.tick(2000);
  assert.equal(join(made[1]), 17, 'once could be the network'); made[1].close(); t.mock.timers.tick(4000);
  assert.equal(join(made[2]), 1); made[2].onmessage({ data: snapshot(1, []) }); assert.equal(link.status, 'online');
  made[2].close(); t.mock.timers.tick(2000); assert.equal(join(made[3]), 1, 'and it stays plain');
  link.close();
});

test('a v4 handshake failure falls back to v3 free driving with heat commands disabled', t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const sockets = [];
  class Socket {
    constructor(url) { this.url = url; this.sent = []; this.readyState = 1; this.bufferedAmount = 0; sockets.push(this); }
    send(data) { this.sent.push(data); }
    close() { this.readyState = 3; this.onclose(); }
  }
  const link = carLink({ url: 'wss://example.test/ws/v4', WebSocket: Socket,
    getState: () => ({position:[0,0,0], rotation:[0,0,0,1]}), onCars() {} });
  sockets[0].close();
  t.mock.timers.tick(2000);
  assert.equal(sockets[1].url, 'wss://example.test/ws/v3');
  sockets[1].onmessage({data:welcome(12)});
  sockets[1].onmessage({data:snapshot(1,[])});
  assert.equal(link.status, 'online');
  assert.equal(link.raceCapable, false);
  assert.equal(link.raceCommand({op:'create'}), false);
  assert.ok(sockets[1].sent.every(data => data instanceof ArrayBuffer));
  link.close();
});

test('the grid can identify a painted rival before they are visible in the 3D scene', () => {
  const remote = remoteCars();
  const cars = one(0, 0, 0);
  cars[0].design = designOf(4, 3);
  remote.push(cars, 0);
  assert.deepEqual(lookOf(remote.designFor(5)), {type:4, paint:3});
  assert.equal(remote.designFor(1), undefined);
  remote.push([], 1);
  assert.equal(remote.designFor(5), undefined);
});

test('the v5 wire: a state carries the sender’s clock after its flags, and a v5 snapshot hands it back', () => {
  const state = { position: [1, 2, 3], rotation: [0, 0, 0, 1], velocity: [4, 0, 5], flags: BRAKING, sent: 70000 };
  const m = new DataView(encodeState(2, state, 0, '', true)), j = new DataView(encodeState(4, state, 9, 'Bo', true));
  assert.equal(m.byteLength, 1 + 55); assert.equal(m.getUint8(53), BRAKING); assert.equal(m.getUint16(54, true), 70000 & 0xffff, 'it wraps at 65.536 s');
  assert.equal(j.byteLength, 4 + 2 + 55); assert.equal(j.getUint16(6 + 53, true), 70000 & 0xffff);
  assert.equal(new DataView(encodeState(2, state)).byteLength, 1 + 53, 'v3 and v4 states stay 53 bytes');
  // the snapshot record grows by the same two bytes
  const v3 = new Uint8Array(snapshot(4, [{ id: 3, design: 1, username: 'Al', position: [1, 2, 3], rotation: [0, 0, 0, 1], velocity: [4, 0, 5], flags: 1 }]));
  const v5 = new Uint8Array(v3.length + 2); v5.set(v3); new DataView(v5.buffer).setUint16(v3.length, 1234, true);
  assert.equal(decodeServer(v5.buffer, true).cars[0].sent, 1234); assert.equal(decodeServer(v3.buffer).cars[0].sent, undefined);
  assert.equal(decodeServer(v3.buffer, true), null, 'a record cut short is refused');
});

test('v5 places each state at its own send time: a MOVE that missed a tick doesn’t make the car surge', () => {
  // a car at 10 m/s sending every 50 ms; jitter makes the 100 ms MOVE arrive late and the 150 ms one never get a tick
  const sends = [0, 50, 50, 100, 200, 250, 300, 350], speeds = timed => {
    const remote = remoteCars(), place = (x, z) => ({ x, z });
    sends.forEach((ms, i) => { const [c] = one(ms / 100, 0, 0, [10, 0, 0]); if (timed) c.sent = ms; remote.push([c], 0.03 + i * 0.05, i + 1); });
    const xs = []; for (let t = 0.2; t <= 0.4; t += 0.01) xs.push(remote.at(t, place)[0].x);
    return xs.slice(1).map((x, i) => (x - xs[i]) / 0.01);
  };
  for (const v of speeds(true)) near(v, 10, 0.05);
  assert.ok(speeds(false).some(v => Math.abs(v - 10) > 3), 'timed by the tick alone, it surges and lags');
});

test('a v5 handshake failure falls back to v4, then v3, and a car that got online tries v5 again next time', t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const sockets = [];
  class Socket { constructor(url) { this.url = url; this.sent = []; this.readyState = 1; this.bufferedAmount = 0; sockets.push(this); } send(d) { this.sent.push(d); } close() { this.readyState = 3; this.onclose(); } }
  const link = carLink({ url: 'wss://example.test/ws/v5', WebSocket: Socket, getState: () => ({ position: [0, 0, 0], rotation: [0, 0, 0, 1] }), onCars() {} });
  sockets[0].onmessage({ data: welcome(1) }); assert.equal(sockets[0].sent[0].byteLength, 4 + 6 + 55, 'the JOIN carries the send time');
  sockets[0].close(); t.mock.timers.tick(2000); assert.equal(sockets[1].url, 'wss://example.test/ws/v5', 'a welcomed line isn’t a refusal');
  sockets[1].close(); t.mock.timers.tick(4000); assert.equal(sockets[2].url, 'wss://example.test/ws/v4');
  sockets[2].onmessage({ data: welcome(2) }); assert.equal(sockets[2].sent[0].byteLength, 4 + 6 + 53, 'v4 states have no send time');
  sockets[2].onmessage({ data: snapshot(1, []) }); assert.equal(link.raceCapable, true);
  sockets[2].close(); t.mock.timers.tick(2000); assert.equal(sockets[3].url, 'wss://example.test/ws/v5');
  link.close();
});

test('softBump: each game’s half of a bump adds up to a fair one — momentum kept, a little bounce, nothing once parting', () => {
  const vec = (car, b) => [Math.cos(car.h) * b.along - Math.sin(car.h) * b.side, -Math.sin(car.h) * b.along - Math.cos(car.h) * b.side]; // (world m/s)
  // rear-end at 15 into 10: the one behind loses what the one ahead gains, and they part at 0.3 of the closing speed
  const back = { x: 0, z: 0, h: 0, v: 15 }, front = { x: 4.5, z: 0, h: 0, v: 10 }, b1 = softBump(back, front), b2 = softBump(front, back);
  near(b1.along, -3.25); near(b2.along, 3.25); near(b1.impact, 5); near(b2.impact, 5);
  near((front.v + b2.along) - (back.v + b1.along), 0.3 * 5);
  // any two cars: the pushes are equal and opposite
  for (const [a, o] of [[{ x: 0, z: 0, h: 0.3, v: 9, slip: 0.2 }, { x: 2, z: 3, h: 2.5, v: 6 }], [{ x: 1, z: -1, h: -1, v: -3 }, { x: -2, z: 0.5, h: 0.4, v: 12 }]]) {
    const p = softBump(a, o), q = softBump(o, a); if (!p) { assert.equal(q, null); continue; }
    const [ax, az] = vec(a, p), [ox, oz] = vec(o, q); near(ax + ox, 0, 1e-9); near(az + oz, 0, 1e-9); near(p.impact, q.impact, 1e-9);
  }
  // a parked car hit from its left is shoved to its right, not along
  const t = softBump({ x: 0, z: 0, h: 0, v: 0 }, { x: 0, z: -2, h: -Math.PI / 2, v: 8 }); near(t.along, 0, 1e-9); assert.ok(t.side < 0); near(t.impact, 8);
  assert.equal(softBump({ x: 0, z: 0, h: Math.PI, v: 5 }, { x: 4, z: 0, h: 0, v: 5 }), null, 'driving apart');
  assert.equal(softBump({ x: 0, z: 0, h: 0, v: 3 }, { x: 0, z: 0, h: 0, v: 0 }), null, 'one on top of the other: no way to push');
});
