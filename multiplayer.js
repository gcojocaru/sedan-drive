// Other drivers on the real map. The car server (github.com/gcojocaru/sedan-drive-beckend) relays each car's place,
// rotation, car type and username to the cars within its range, 20 times a second, over one binary WebSocket. Here:
// its wire format, the frame every player shares, buffered snapshot interpolation, and the connection, which comes back by
// itself. Pure: no DOM, no three, and the network only through a passed-in WebSocket.
export const CAR_SERVER = 'wss://sedan-drive-beckend-production.up.railway.app/ws/v5';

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

// The wire (v3), all little-endian (the server's README has the table). A state is 53 bytes: f64 x y z, f32
// quaternion, f32 velocity x y z (real m/s, x east, z south), u8 flags (BRAKING, and the race bits below; the server
// relays the byte as it is). JOIN (4): u8, u16 design, u8 username byte length, UTF-8 username, state; MOVE (2): u8, state.
// v5 (`timed`) is v4 with a u16 `sent` after the flags: the sender's clock in ms, wrapping, so the others know when
// each state was true (cars on older protocols carry the server's arrival time there instead).
export const BRAKING = 1;
// Legacy course flags remain visible to older clients. V4 identifies a heat and its participants
// separately and distributes the official start and finishing times outside the proximity filter.
export const RACING = 2, STARTING = 4, RACE_ID_SHIFT = 3, RACE_ID_MASK = 0x1f;
export const raceFlags = (id, started = false) => RACING | (started ? STARTING : 0) | ((Math.max(0, Math.min(RACE_ID_MASK, Math.round(id) || 0)) & RACE_ID_MASK) << RACE_ID_SHIFT);
export const raceIn = flags => (flags & RACING) ? { id: (flags >> RACE_ID_SHIFT) & RACE_ID_MASK, started: !!(flags & STARTING) } : null;
const STATE = 53, MAX_USERNAME_BYTES = 24, encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', { fatal: true });
export function validUsername(value) {
  return typeof value === 'string' && value.length > 0 && value.trim() === value && !/\p{Cc}/u.test(value) && encoder.encode(value).length <= MAX_USERNAME_BYTES;
}
export function encodeState(type, { position, rotation, velocity = [0, 0, 0], flags = 0, sent = 0 }, design = 0, username = '', timed = false) {
  const join = type === 4, name = join ? encoder.encode(username) : null, o = join ? 4 + name.length : 1, v = new DataView(new ArrayBuffer(o + STATE + (timed ? 2 : 0)));
  if (![...position, ...rotation, ...velocity].every(Number.isFinite) || position.length !== 3 || rotation.length !== 4 || velocity.length !== 3) throw new Error('Invalid state');
  if (join && !validUsername(username)) throw new Error('Invalid username');
  v.setUint8(0, type); if (join) { v.setUint16(1, design, true); v.setUint8(3, name.length); new Uint8Array(v.buffer).set(name, 4); }
  position.forEach((n, i) => v.setFloat64(o + 8 * i, n, true)); rotation.forEach((n, i) => v.setFloat32(o + 24 + 4 * i, n, true));
  velocity.forEach((n, i) => v.setFloat32(o + 40 + 4 * i, n, true)); v.setUint8(o + 52, flags);
  if (timed) v.setUint16(o + 53, sent & 0xffff, true);
  return v.buffer;
}
// WELCOME (1): u8, u32 id → { type: 1, id }. SNAPSHOT (3): u8, u32 tick, then variable records (u32 id, u16
// design, u8 username byte length, username, state) → { type: 3, tick, cars }. Anything else → null.
export function decodeServer(data, timed = false) {
  const size = STATE + (timed ? 2 : 0);
  const v = new DataView(data), n = v.byteLength, type = n >= 5 ? v.getUint8(0) : 0;
  if (type === 1 && n === 5) return { type, id: v.getUint32(1, true) };
  if (type !== 3) return null;
  const cars = [], f32 = (o, k) => Array.from({ length: k }, (_, i) => v.getFloat32(o + 4 * i, true));
  try { for (let o = 5; o < n;) {
    if (cars.length === 99 || o + 7 + size > n) return null;
    const nameLength = v.getUint8(o + 6), state = o + 7 + nameLength;
    if (!nameLength || nameLength > MAX_USERNAME_BYTES || state + size > n) return null;
    const username = decoder.decode(new Uint8Array(data, o + 7, nameLength));
    if (!validUsername(username)) return null;
    cars.push({ id: v.getUint32(o, true), design: v.getUint16(o + 4, true), username,
      position: [0, 1, 2].map(i => v.getFloat64(state + 8 * i, true)), rotation: f32(state + 24, 4), velocity: f32(state + 40, 3), flags: v.getUint8(state + 52), ...(timed && { sent: v.getUint16(state + 53, true) }) });
    o = state + size;
  } } catch { return null; }
  return { type, tick: v.getUint32(1, true), cars };
}

// The design number a car joins with says how it looks: its type (the index into car-catalog.js, three bits: 0 the
// sedan, 1 the VAZ, then the others) and its paint (an index into the garage's paints, 0 the factory's). The server only
// lets in designs under its DESIGN_COUNT (1024 is plenty for 8 types × 9 paints). The low bits keep old designs 0 and
// 1 meaning the sedan and the VAZ.
export const CAR_BITS = 3, CAR_MASK = (1 << CAR_BITS) - 1;
export const designOf = (type, paint) => (Math.max(0, Math.min(CAR_MASK, Math.floor(type) || 0))) + (CAR_MASK + 1) * Math.max(0, Math.floor(paint) || 0);
export const lookOf = design => ({ type: design & CAR_MASK, paint: design >> CAR_BITS });

// The other cars between snapshots. push(cars, t, tick) takes a snapshot (the whole visible set: a car not in it is gone)
// received at local time t seconds; at(t, place) → the cars where they are now, each the same object every time:
// { id, design, username, paint, human, x, z, h, v, s, up, braking, brake }, shaped like a traffic.js car so the traffic view,
// sounds and minimap take it. place(x, z) → { x, z } turns a shared place into the region's, or null to leave it out.
// `up` is the height above the plain ground (a bridge's deck), `s` the distance driven (the wheels turn by it).
// The server tick is a wrapping 20 Hz broadcast sequence, not the time that each car sent its MOVE. It orders snapshots
// and restores their nominal 50 ms spacing through a delayed burst; the first tick still has to be anchored to its local
// arrival time. On v5 each car's own send time (`sent`, sentTime below) places its states instead. Each car is drawn `delay` seconds
// behind that timeline, interpolated through a short buffer. Its `collision` body is predicted to the current time instead,
// so visual latency cannot hold the local car against a remote car's old position. Past the newest state either pose is
// carried by the velocity it sent
// (and the rate its heading was turning) for at most `lead` seconds. Only a correction caused by a late packet is eased;
// its position and heading recovery rates are bounded, while ordinary interpolation is applied directly and does not
// acquire a second smoothing delay. The protocol has no teleport/respawn bit: a displacement beyond the conservative
// speed-scaled limit resets immediately, but a smaller teleport (or one that only changes heading) must look like a
// correction. A state the same as the last is the server repeating its latest MOVE, not a new sample.
const ID0 = 1e6; // (their ids start above any traffic car's: the sounds tell cars apart by id)
const turn = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
const SERVER_STEP = 0.05, HALF_TICK = 0x80000000;
// Ground metres: faster cars can cover more of a gap legitimately, but even at speed a large discontinuity is a teleport.
export const visualCorrectionLimit = speedMps => Math.min(25, Math.max(8, (Number.isFinite(speedMps) ? Math.abs(speedMps) : 0) * 0.4));
const recoverySpeed = speedMps => Math.min(25, Math.max(8, speedMps * 0.5));
export function remoteCars({ lead = 0.25, delay = 0.1, ease = 0.1, bufferSize = 8 } = {}) {
  const known = new Map(), out = [], cap = Math.max(5, Math.min(10, Math.floor(bufferSize) || 8));
  let lastTick = null, lastSnapshotTime = null;
  const mix = (a, b, f) => a + (b - a) * f;
  function poseAt(snapshots, t) {
    const first = snapshots[0], last = snapshots[snapshots.length - 1];
    if (t <= first.t) return { ...first, since: 0 };
    for (let i = 1; i < snapshots.length; i++) {
      const b = snapshots[i]; if (t > b.t) continue;
      const a = snapshots[i - 1], f = (t - a.t) / (b.t - a.t), state = f < 1 ? a : b;
      return { x: mix(a.x, b.x, f), z: mix(a.z, b.z, f), h: a.h + turn(a.h, b.h) * f, up: mix(a.up, b.up, f),
        v: mix(a.v, b.v, f), speed: mix(a.speed, b.speed, f), slowing: mix(a.slowing, b.slowing, f), braking: state.braking, flags: state.flags, since: 0 };
    }
    const since = Math.max(0, t - last.t), age = Math.min(lead, since);
    return { x: last.x + last.vx * age, z: last.z + last.vz * age, h: last.h + last.w * age, up: last.up,
      v: since < 1 ? last.v : 0, speed: since < 1 ? last.speed : 0, slowing: last.slowing, braking: last.braking && since < 1, flags: since < 1 ? last.flags : 0, since };
  }
  function decay(k, t) {
    const c = k.correction; if (c.t === null) { c.t = t; return; }
    const dt = Math.max(0, t - c.t), a = ease > 0 ? Math.exp(-dt / ease) : 0, d = Math.hypot(c.x, c.z);
    const p = ease > 0 && d ? Math.max(a, 1 - c.rate * dt / d) : a;
    const ah = ease > 0 && c.h ? Math.max(a, 1 - 2 * dt / Math.abs(c.h)) : a;
    const au = ease > 0 && c.up ? Math.max(a, 1 - 8 * dt / Math.abs(c.up)) : a;
    c.x *= Math.max(0, p); c.z *= Math.max(0, p); c.h *= Math.max(0, ah); c.up *= Math.max(0, au); c.t = t;
    if (Math.hypot(c.x, c.z) < 1e-6) c.x = c.z = 0;
    if (Math.abs(c.h) < 1e-6) c.h = 0; if (Math.abs(c.up) < 1e-6) c.up = 0;
  }
  function timeOf(t, tick) {
    if (tick === null) return null; // a closed connection: reset below, so a new server/process may start at any tick
    if (Number.isInteger(tick) && tick >= 0 && tick <= 0xffffffff) {
      tick >>>= 0;
      if (lastTick !== null) {
        const d = (tick - lastTick) >>> 0;
        if (!d || d >= HALF_TICK) return false; // duplicate or older, including across u32 wrap
        lastSnapshotTime += d * SERVER_STEP;
      } else lastSnapshotTime = t;
      lastTick = tick;
      return lastSnapshotTime;
    }
    // Tests and old callers without a server tick retain arrival-time behavior, but cannot insert obsolete samples.
    if (lastTick === null && lastSnapshotTime !== null && t <= lastSnapshotTime) return false;
    return lastSnapshotTime = t;
  }
  // v5: when a state was true, on this timeline: its sender's clock (unwrapped) plus the least delay seen from that
  // sender, which creeps up 1 ms a second so two clocks drifting apart can't leave it behind. Unlike the tick, this
  // keeps a MOVE that just missed one tick (or two that landed in one) at its own time, so the car doesn't surge and lag.
  function sentTime(k, sent, arrived) {
    const s = k.sent === undefined ? sent / 1000 : k.sentAt + ((sent - k.sent) & 0xffff) / 1000, lag = arrived - s;
    k.lag = k.sent === undefined ? lag : Math.min(lag, k.lag + 0.001 * (s - k.sentAt)); k.sent = sent; k.sentAt = s;
    return s + k.lag;
  }
  function push(cars, t, tick) {
    const sampleTime = timeOf(t, tick);
    if (sampleTime === false) return;
    if (sampleTime === null) { known.clear(); lastTick = lastSnapshotTime = null; return; }
    const live = new Set();
    for (const c of cars) {
      live.add(c.id);
      let k = known.get(c.id);
      if (!k) {
        const id = ID0 + c.id, collision = { id, networkId: c.id, human: true, active: false, x: 0, z: 0, h: 0, v: 0 };
        known.set(c.id, k = { car: { id, networkId: c.id, design: c.design, username: c.username, paint: c.id * 7919, human: true, x: 0, z: 0, h: 0, v: 0, s: 0, up: 0, braking: false, brake: 0, collision },
        snapshots: [], correction: { x: 0, z: 0, h: 0, up: 0, rate: Infinity, t: null }, renderTime: null, t: null });
      }
      k.car.username = c.username;
      const snapshots = k.snapshots, l = snapshots[snapshots.length - 1];
      const [x, y, z] = c.position, [vx, , vz] = c.velocity ?? [0, 0, 0], h = yawOf(c.rotation), g = groundScale(z), svx = vx / g, svz = vz / g, up = Math.max(0, y);
      if (l && l.x === x && l.z === z && l.h === h && l.up === up && l.vx === svx && l.vz === svz && l.flags === c.flags) continue;
      const when = c.sent === undefined ? sampleTime : sentTime(k, c.sent, sampleTime), dt = l ? when - l.t : 0; if (l && dt <= 0) continue;
      const v = vx * Math.cos(h) - vz * Math.sin(h), speed = Math.max(Math.hypot(vx, vz), l?.speed ?? 0), fresh = dt > 0 && dt < 0.5; // v: along its heading
      const next = { t: when, x, z, h, up, vx: svx, vz: svz, v, speed: Math.hypot(vx, vz), braking: !!(c.flags & BRAKING), flags: c.flags,
        w: fresh ? Math.max(-3, Math.min(3, (l.w + turn(l.h, h) / dt) / 2)) : 0, slowing: fresh ? Math.max(0, (Math.abs(l.v) - Math.abs(v)) / dt) : 0 };
      const before = l && k.renderTime !== null ? poseAt(snapshots, k.renderTime) : null;
      const predicted = l && poseAt(snapshots, when), reset = predicted && Math.hypot(x - predicted.x, z - predicted.z) * groundScale(z) > visualCorrectionLimit(speed);
      if (reset) { snapshots.length = 0; Object.assign(k.correction, { x: 0, z: 0, h: 0, up: 0, rate: Infinity, t }); }
      snapshots.push(next); while (snapshots.length > cap) snapshots.shift();
      if (before && !reset) {
        decay(k, t);
        const after = poseAt(snapshots, k.renderTime), dx = before.x - after.x, dz = before.z - after.z;
        if (Math.hypot(dx, dz) * groundScale(after.z) > visualCorrectionLimit(speed)) Object.assign(k.correction, { x: 0, z: 0, h: 0, up: 0, rate: Infinity });
        else {
          k.correction.x += dx; k.correction.z += dz; k.correction.h = turn(0, k.correction.h + turn(after.h, before.h)); k.correction.up += before.up - after.up;
          k.correction.rate = recoverySpeed(speed) / groundScale(after.z);
        }
      }
    }
    for (const id of known.keys()) if (!live.has(id)) known.delete(id);
  }
  function at(t, place) {
    out.length = 0;
    for (const k of known.values()) {
      const c = k.car, snapshots = k.snapshots; if (!snapshots.length) continue;
      const renderTime = t - delay, pose = poseAt(snapshots, renderTime), physical = poseAt(snapshots, t), dt = k.t === null ? 0 : Math.max(0, Math.min(0.1, t - k.t));
      decay(k, t); k.renderTime = renderTime; k.t = t;
      const x = pose.x + k.correction.x, z = pose.z + k.correction.z, p = place(x, z); if (!p) continue;
      c.x = p.x; c.z = p.z; c.h = pose.h + k.correction.h; c.up = pose.up + k.correction.up; c.v = pose.v; c.s += c.v * dt;
      c.braking = pose.braking; c.brake = c.braking ? pose.slowing : 0; c.flags = pose.flags;
      const body = c.collision, q = place(physical.x, physical.z); body.active = !!q;
      if (q) { body.x = q.x; body.z = q.z; body.h = physical.h; body.v = physical.v; }
      out.push(c);
    }
    return out;
  }
  return { push, at, designFor(id) { return known.get(id)?.car.design; }, clear() { known.clear(); lastTick = lastSnapshotTime = null; } };
}

// A bump between two players' cars, worked out from this car's side: each game moves only its own car, so the two
// halves make it mutual. Equal masses, a little bounce (e), pushed along the line between their middles. me, other: { x, z,
// h, v, slip? } (heading, speed, and the slide from heading to travel). → null when they are already parting, else
// { along, side, impact }: m/s to add along this car's heading and across it (+ to its left), and the closing speed.
export function softBump(me, other, e = 0.3) {
  let nx = me.x - other.x, nz = me.z - other.z; const d = Math.hypot(nx, nz); if (!d) return null; nx /= d; nz /= d;
  const way = me.h + (me.slip || 0), its = other.h + (other.slip || 0), rx = Math.cos(way) * me.v - Math.cos(its) * other.v, rz = Math.sin(its) * other.v - Math.sin(way) * me.v;
  const impact = -(rx * nx + rz * nz); if (!(impact > 0)) return null;
  const k = (1 + e) / 2 * impact, s = Math.sin(me.h), c = Math.cos(me.h); // (left of the heading: (−sin h, −cos h))
  return { along: k * (nx * c - nz * s), side: -k * (nx * s + nz * c), impact };
}

// A car in the way only counts for a move that brings us nearer to it: players see each other a moment late, so two
// cars can end up in one another, and whoever moves apart (from a to b) must be let go. → the car, or null
export const closing = (c, ax, az, bx, bz) => c && Math.hypot(c.x - bx, c.z - bz) < Math.hypot(c.x - ax, c.z - az) ? c : null;

// The connection. getState() → { position: [x, y, z], rotation: [x, y, z, w], velocity: [x, y, z], flags } (the place in
// the shared frame, the velocity in real m/s), or null to send
// nothing this time; onCars(cars, tick) gets each snapshot (and [], null when the line drops); onStatus('connecting' | 'online' |
// 'offline'). The server greets with WELCOME, takes one JOIN and then a MOVE 20 times a second (it drops a car quiet
// for 30 s), and its first snapshot means the JOIN was taken. A dropped line is tried again after 2 s, then 4, up to
// 30. A server that drops the line twice right after the JOIN doesn't know the design (its DESIGN_COUNT is lower):
// from then on the car joins as `plain`, its type alone. → { close(), id, status }
export function carLink({ url = CAR_SERVER, WebSocket: WS = globalThis.WebSocket, design = 0, plain = design, username = 'Driver', getState, onCars, onStatus = () => {}, onRace = () => {}, rate = 50 }) {
  let ws, id = null, timer, again, wait = 2000, closed = false, status = '', refused = 0;
  let endpoint = url, offset = null, lastProbe = null, bestRtt = Infinity;
  const usesV4 = () => /\/ws\/v[45](?:[?#]|$)/.test(endpoint), timed = () => /\/ws\/v5(?:[?#]|$)/.test(endpoint); // (v4 and up: races)
  const sendControl = message => {
    if (closed || !usesV4() || ws?.readyState !== 1 || ws.bufferedAmount > 8192) return false;
    try { ws.send(JSON.stringify(message)); return true; } catch { return false; }
  };
  const probe = () => {
    const echo = performance.now();
    if (sendControl({ op: 'clock', echo })) lastProbe = echo;
  };
  function receiveControl(text) {
    let msg;
    try { msg = JSON.parse(text); } catch { return false; }
    if (msg?.op === 'clock' && Number.isFinite(msg.now)) {
      if (msg.echo !== lastProbe) return true;
      const t = performance.now(), rtt = t - lastProbe;
      if (rtt < bestRtt) { bestRtt = rtt; offset = t - rtt / 2 - msg.now; }
    } else if (msg?.op === 'heat' && Array.isArray(msg.racers) && Number.isFinite(msg.now)) {
      if (offset === null) offset = performance.now() - msg.now;
      onRace(msg);
    } else if (msg?.op === 'left' && typeof msg.heat === 'string') onRace(msg);
    else if (msg?.op === 'error' && typeof msg.message === 'string') onRace(msg);
    else return false;
    return true;
  }
  const say = s => { if (s !== status) onStatus(status = s); };
  function open() {
    if (closed) return;
    say('connecting'); id = null; offset = null; bestRtt = Infinity; lastProbe = null; let ready = false, joined = false, state;
    const s = ws = new WS(endpoint); s.binaryType = 'arraybuffer';
    const send = type => { // (nothing while the socket is behind: the next state replaces this one anyway)
      if (s.readyState !== 1 || s.bufferedAmount > 0 || !(state = getState() ?? state)) return false;
      try { s.send(encodeState(type, timed() ? { ...state, sent: Math.round(performance.now()) } : state, refused > 1 ? plain : design, username, timed())); return true; } catch { s.close(); return false; }
    };
    s.onmessage = e => {
      if (closed || s !== ws) return;
      if (typeof e.data === 'string') {
        if (!joined || !usesV4() || !receiveControl(e.data)) s.close();
        return;
      }
      const m = decodeServer(e.data, timed());
      if (!m) return s.close();
      if (m.type === 1) { id = m.id; timer = setInterval(() => {
        if (joined) send(2); else joined = send(4);
        if (ready && usesV4() && (lastProbe === null || performance.now() - lastProbe > 15000)) probe();
      }, rate); joined = send(4); }
      else if (joined) { if (!ready) { ready = true; wait = 2000; if (refused < 2) refused = 0; if (usesV4()) probe(); say('online'); } onCars(m.cars, m.tick); }
    };
    s.onerror = () => {};
    s.onclose = () => { if (s !== ws) return; clearInterval(timer); if (joined && !ready) refused++;
      if (ready && endpoint !== url) endpoint = url; // (online on an older protocol: the next try is the newest again)
      else if (id === null && usesV4()) endpoint = endpoint.replace(/v([45])(?=[?#]|$)/, (_, n) => 'v' + (n - 1)); // (a server without it: v5 → v4 → v3)
      if (closed) return; onCars([], null); say('offline'); again = setTimeout(open, wait); wait = Math.min(30000, wait * 2); };
  }
  open();
  return { get id() { return id; }, get status() { return status; },
    get raceCapable() { return usesV4() && status === 'online' && !closed; },
    raceCommand(message) {
      if (status !== 'online' || !usesV4()) return false;
      if (sendControl(message)) return true;
      ws.close();
      return false;
    },
    localRaceTime(serverMs) { return performance.timeOrigin + serverMs + offset; },
    close() { closed = true; clearInterval(timer); clearTimeout(again); ws?.close(); say('offline'); } };
}
