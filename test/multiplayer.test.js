import test from 'node:test';
import assert from 'node:assert/strict';
import { toShared, fromShared, yawQuat, yawOf, encodeState, decodeServer, remoteCars, carLink, closing } from '../multiplayer.js';
import { carAt } from '../traffic.js';
import { regionAround, toLocal, toLatLon } from '../area-tiles.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + ' ≠ ' + b);
// a snapshot as the server writes it: u8 3, u32 tick, then per car u32 id, u16 design, f64 x y z, f32 quaternion
function snapshot(tick, cars) {
  const v = new DataView(new ArrayBuffer(5 + 46 * cars.length)); v.setUint8(0, 3); v.setUint32(1, tick, true);
  cars.forEach((c, k) => { const o = 5 + 46 * k; v.setUint32(o, c.id, true); v.setUint16(o + 4, c.design, true);
    c.position.forEach((n, i) => v.setFloat64(o + 6 + 8 * i, n, true)); c.rotation.forEach((n, i) => v.setFloat32(o + 30 + 4 * i, n, true)); });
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

test('the wire: JOIN is 43 bytes and MOVE 41, little-endian, as the server reads them', () => {
  const state = { position: [1250.5, 0.2, -830], rotation: [0, 0, 0, 1] }, j = new DataView(encodeState(4, state, 1)), m = new DataView(encodeState(2, state));
  assert.equal(j.byteLength, 43); assert.equal(m.byteLength, 41);
  assert.equal(j.getUint8(0), 4); assert.equal(j.getUint16(1, true), 1); assert.equal(j.getFloat64(3, true), 1250.5); assert.equal(j.getFloat64(19, true), -830); assert.equal(j.getFloat32(39, true), 1);
  assert.equal(m.getUint8(0), 2); assert.equal(m.getFloat64(1, true), 1250.5); assert.equal(m.getFloat32(37, true), 1);
  assert.throws(() => encodeState(2, { position: [NaN, 0, 0], rotation: [0, 0, 0, 1] }));
});

test('the wire: WELCOME and SNAPSHOT decode, and anything else is refused', () => {
  assert.deepEqual(decodeServer(welcome(7)), { type: 1, id: 7 });
  const s = decodeServer(snapshot(9, [{ id: 2, design: 1, position: [20000000.125, 3, -4], rotation: [0, 0, 0, 1] }]));
  assert.deepEqual(s, { type: 3, tick: 9, cars: [{ id: 2, design: 1, position: [20000000.125, 3, -4], rotation: [0, 0, 0, 1] }] });
  assert.deepEqual(decodeServer(snapshot(1, [])).cars, []);
  assert.equal(decodeServer(new ArrayBuffer(7)), null); assert.equal(decodeServer(new ArrayBuffer(2)), null);
});

test('other cars move smoothly between snapshots, a little behind, and go when a snapshot leaves them out', () => {
  const R = remoteCars({ delay: 0.1 }), here = (x, z) => ({ x, z }), car = (x, h = 0) => [{ id: 5, design: 0, position: [x, 0, 0], rotation: yawQuat(h) }];
  for (let i = 0; i <= 20; i++) R.push(car(i * 0.5), i * 0.05); // 10 m/s along +x, at the equator
  const [c] = R.at(1.0, here); near(c.x, 9, 1e-9); assert.ok(c.human && c.id >= 1e6);
  const [d] = R.at(1.025, here); assert.equal(d, c, 'the same object each time'); near(d.x, 9.25, 1e-9);
  assert.ok(Math.abs(c.v - 10) < 0.5, 'speed ' + c.v); assert.ok(c.s > 0.2 && c.s < 0.3, 'driven ' + c.s);
  near(R.at(5, here)[0].x, 10, 1e-9); // (no newer snapshot: it holds where it was last)
  R.push([], 1.1); assert.equal(R.at(1.2, here).length, 0);
});

test('other cars: the turn is the short way round, a far jump is not driven through, and a place outside the region is left out', () => {
  const R = remoteCars({ delay: 0 }), here = (x, z) => ({ x, z });
  R.push([{ id: 1, design: 0, position: [0, 2, 0], rotation: yawQuat(3.0) }], 0); R.push([{ id: 1, design: 0, position: [1, 2, 0], rotation: yawQuat(-3.0) }], 1);
  const [c] = R.at(0.5, here); assert.ok(Math.abs(Math.abs(c.h) - Math.PI) < 0.01, 'heading ' + c.h); near(c.up, 2);
  R.push([{ id: 1, design: 0, position: [900, 0, 0], rotation: yawQuat(0) }], 2);
  assert.equal(R.at(1.5, here)[0].x, 900); assert.equal(R.at(1.5, here)[0].v, 0);
  assert.equal(R.at(1.5, () => null).length, 0);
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
