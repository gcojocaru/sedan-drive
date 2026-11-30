// Other drivers on the real map. The car server (github.com/gcojocaru/sedan-drive-beckend) relays each car's place,
// rotation and car type to the cars within its range, 20 times a second, over one binary WebSocket. Here: its wire
// format, the frame every player shares, the smoothing between snapshots, and the connection, which comes back by
// itself. Pure: no DOM, no three, and the network only through a passed-in WebSocket.
export const CAR_SERVER = 'wss://sedan-drive-beckend-production.up.railway.app/ws/v1';

// The shared frame: Web Mercator metres, x east and z south like the game's own regions, so a heading means the same
// in both. Each region is local to its own corner (area-tiles.js), which is why places go through lat/lon. A Mercator
// metre is cos(lat) of a real one: the server's range shrinks by that much on the ground.
const R = 6378137, rad = d => d * Math.PI / 180;
export const toShared = (lat, lon) => [R * rad(lon), -R * Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2))];
export const fromShared = (x, z) => ({ lat: (2 * Math.atan(Math.exp(-z / R)) - Math.PI / 2) * 180 / Math.PI, lon: x / R * 180 / Math.PI });
const groundScale = z => 1 / Math.cosh(z / R); // real metres to a shared metre, at z

// A heading (radians about y, 0 along +x, as st.h in drive-core.js) as an XYZW quaternion, and back from any rotation.
export const yawQuat = h => [0, Math.sin(h / 2), 0, Math.cos(h / 2)];
export const yawOf = ([x, y, z, w]) => Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));

// The wire, all little-endian (the server's README has the table). JOIN (4): u8, u16 design, f64 x y z, f32 quaternion;
// MOVE (2): the same without the design.
export function encodeState(type, { position, rotation }, design = 0) {
  const join = type === 4, o = join ? 3 : 1, v = new DataView(new ArrayBuffer(o + 40));
  if (![...position, ...rotation].every(Number.isFinite) || position.length !== 3 || rotation.length !== 4) throw new Error('Invalid transform');
  v.setUint8(0, type); if (join) v.setUint16(1, design, true);
  position.forEach((n, i) => v.setFloat64(o + 8 * i, n, true)); rotation.forEach((n, i) => v.setFloat32(o + 24 + 4 * i, n, true));
  return v.buffer;
}
// WELCOME (1): u8, u32 id → { type: 1, id }. SNAPSHOT (3): u8, u32 tick, then 46 bytes a car (u32 id, u16 design,
// f64 x y z, f32 quaternion) → { type: 3, tick, cars }. Anything else → null.
export function decodeServer(data) {
  const v = new DataView(data), n = v.byteLength, type = n >= 5 ? v.getUint8(0) : 0;
  if (type === 1 && n === 5) return { type, id: v.getUint32(1, true) };
  if (type !== 3 || (n - 5) % 46) return null;
  const cars = [];
  for (let o = 5; o < n; o += 46) cars.push({ id: v.getUint32(o, true), design: v.getUint16(o + 4, true),
    position: [0, 1, 2].map(i => v.getFloat64(o + 6 + 8 * i, true)), rotation: [0, 1, 2, 3].map(i => v.getFloat32(o + 30 + 4 * i, true)) });
  return { type, tick: v.getUint32(1, true), cars };
}

// The other cars between snapshots. push(cars, t) takes a snapshot (the whole visible set: a car not in it is gone) at
// t seconds; at(t, place) → the cars as they were `delay` seconds before t, each the same object every time:
// { id, design, paint, human, x, z, h, v, s, up, braking, brake }, shaped like a traffic.js car so the traffic view,
// sounds and minimap take it. place(x, z) → { x, z } turns a shared place into the region's, or null to leave it out.
// `up` is the height above the plain ground (a bridge's deck), `s` the distance driven (the wheels turn by it).
const ID0 = 1e6; // (their ids start above any traffic car's: the sounds tell cars apart by id)
const turn = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
export function remoteCars({ delay = 0.12, keep = 20 } = {}) {
  const known = new Map(), out = [];
  function push(cars, t) {
    const live = new Set();
    for (const c of cars) {
      live.add(c.id);
      let k = known.get(c.id);
      if (!k) known.set(c.id, k = { car: { id: ID0 + c.id, design: c.design, paint: c.id * 7919, human: true, x: 0, z: 0, h: 0, v: 0, s: 0, up: 0, braking: false, brake: 0 }, log: [], t: null });
      const [x, y, z] = c.position, h = yawOf(c.rotation), last = k.log.at(-1), s = { t, x, z, h, up: Math.max(0, y), v: 0 };
      if (last && t > last.t) { // the speed along its heading, in real metres, smoothed (their sends and our snapshots don't keep step)
        const raw = ((x - last.x) * Math.cos(h) - (z - last.z) * Math.sin(h)) * groundScale(z) / (t - last.t);
        s.v = Math.abs(raw) > 90 ? 0 : last.v + (raw - last.v) * 0.3; // (a jump is a reset or a new area, not driving)
      }
      if (!last || t > last.t) k.log.push(s);
      if (k.log.length > keep) k.log.shift();
    }
    for (const id of known.keys()) if (!live.has(id)) known.delete(id);
  }
  function at(t, place) {
    out.length = 0;
    for (const k of known.values()) {
      const log = k.log, T = t - delay, c = k.car;
      let i = log.length - 1; while (i > 0 && log[i - 1].t >= T) i--; // log[i]: the first sample at or after T (or the newest)
      const b = log[i], a = log[i - 1] ?? b, u = b.t > a.t ? Math.max(0, Math.min(1, (T - a.t) / (b.t - a.t))) : 1;
      const far = Math.hypot(b.x - a.x, b.z - a.z) > 30, w = far ? 1 : u; // (a jump isn't driven through)
      const p = place(a.x + (b.x - a.x) * w, a.z + (b.z - a.z) * w); if (!p) { k.t = null; continue; }
      const v = a.v + (b.v - a.v) * w, dt = k.t === null ? 0 : Math.max(0, Math.min(0.25, t - k.t)), acc = dt ? (v - c.v) / dt : 0;
      c.x = p.x; c.z = p.z; c.h = a.h + turn(a.h, b.h) * w; c.up = a.up + (b.up - a.up) * w;
      c.brake = Math.max(0, -acc) * 0.2 + c.brake * 0.8; c.braking = c.brake > 2 && v > 0.5; c.v = v; c.s += v * dt; k.t = t;
      out.push(c);
    }
    return out;
  }
  return { push, at, clear() { known.clear(); } };
}

// A car in the way only counts for a move that brings us nearer to it: players see each other a moment late, so two
// cars can end up in one another, and whoever moves apart (from a to b) must be let go. → the car, or null
export const closing = (c, ax, az, bx, bz) => c && Math.hypot(c.x - bx, c.z - bz) < Math.hypot(c.x - ax, c.z - az) ? c : null;

// The connection. getState() → { position: [x, y, z], rotation: [x, y, z, w] } in the shared frame, or null to send
// nothing this time; onCars(cars) gets each snapshot (and [] when the line drops); onStatus('connecting' | 'online' |
// 'offline'). The server greets with WELCOME, takes one JOIN and then a MOVE 20 times a second (it drops a car quiet
// for 30 s), and its first snapshot means the JOIN was taken. A dropped line is tried again after 2 s, then 4, up to
// 30. → { close(), id, status }
export function carLink({ url = CAR_SERVER, WebSocket: WS = globalThis.WebSocket, design = 0, getState, onCars, onStatus = () => {}, rate = 50 }) {
  let ws, id = null, timer, again, wait = 2000, closed = false, status = '';
  const say = s => { if (s !== status) onStatus(status = s); };
  function open() {
    if (closed) return;
    say('connecting'); id = null; let ready = false, joined = false, state;
    const s = ws = new WS(url); s.binaryType = 'arraybuffer';
    const send = type => { // (nothing while the socket is behind: the next state replaces this one anyway)
      if (s.readyState !== 1 || s.bufferedAmount > 0 || !(state = getState() ?? state)) return false;
      try { s.send(encodeState(type, state, design)); return true; } catch { s.close(); return false; }
    };
    s.onmessage = e => {
      const m = typeof e.data === 'string' ? null : decodeServer(e.data);
      if (!m) return s.close();
      if (m.type === 1) { id = m.id; timer = setInterval(() => { if (joined) send(2); else joined = send(4); }, rate); joined = send(4); }
      else if (joined) { if (!ready) { ready = true; wait = 2000; say('online'); } onCars(m.cars, m.tick); }
    };
    s.onerror = () => {};
    s.onclose = () => { if (s !== ws) return; clearInterval(timer); onCars([], null); if (closed) return; say('offline'); again = setTimeout(open, wait); wait = Math.min(30000, wait * 2); };
  }
  open();
  return { get id() { return id; }, get status() { return status; },
    close() { closed = true; clearInterval(timer); clearTimeout(again); ws?.close(); say('offline'); } };
}
