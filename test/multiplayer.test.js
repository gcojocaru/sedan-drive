import test from 'node:test';
import assert from 'node:assert/strict';
import { toShared, fromShared, yawQuat, yawOf, encodeState, decodeServer, remoteCars, carLink, closing, designOf, lookOf, validUsername, BRAKING, RACING, STARTING, raceFlags, raceIn } from '../multiplayer.js';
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
