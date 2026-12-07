import test from 'node:test';
import assert from 'node:assert/strict';
import { carProps } from '../car-catalog.js';
import { readKeys, step, stopCar, speedHud, chaseCamera, bodyHit, roomAhead, rearGap, REVERSE_LOOK, fovFor, setBeams, BEAMS, CAMERAS, nextCamera, repaint, syncCar, LAMPS, lean, steerFor, LOCK, steerGeo, attitude, ATT } from '../drive-core.js';

const ROAD = { vmax: 42, drag: 0.02, rough: false }, GRASS = { vmax: 12, drag: 0.7, rough: true }, TUNE = { power: 7.4, idle: 0.5, vtop: 50 };
const car = () => ({ pos: { x: 0, z: 0 }, h: 0, v: 0, steer: 0, spin: 0, roll: 0, pitch: 0 });
function drive(st, k, seconds, surf = ROAD, collide) { let s; for (let t = 0; t < seconds * 60; t++) s = step(st, k, 1 / 60, surf, TUNE, collide); return s; }

test('keys map to controls', () => {
  assert.deepEqual(readKeys({ ArrowUp: true, KeyA: true, Space: true }), { up: true, dn: undefined, lf: true, rt: undefined, hb: true });
});

test('accelerates on the road, slower and lower off it, and never past the top speed', () => {
  const road = car(), grass = car();
  drive(road, { up: true }, 10); drive(grass, { up: true }, 10, GRASS);
  assert.ok(road.v > 25 && road.v <= TUNE.vtop, 'road ' + road.v);
  assert.ok(grass.v > 5 && grass.v < 12, 'grass ' + grass.v);
  assert.ok(road.pos.x > 100 && Math.abs(road.pos.z) < 1e-9, 'drives straight along +x');
  const fast = { ...car(), v: 80 }; step(fast, {}, 1 / 60, ROAD, TUNE);
  assert.equal(fast.v, TUNE.vtop);
});

test('a car rated slower than the road runs out of engine at its own top speed', () => {
  const slow = car(), tune = { power: 7.4, idle: 0.5, vtop: 20 }; // the VAZ's idea of fast
  let s; for (let t = 0; t < 10 * 60; t++) s = step(slow, { up: true }, 1 / 60, ROAD, tune);
  assert.ok(slow.v <= 20, 'never past its own clamp: ' + slow.v);
  assert.ok(slow.v > 15, 'but still rolling near it: ' + slow.v);
});

test('on a smooth road a car pulls to its rated top, not a ~120 km/h wall', () => {
  const tarmac = { vmax: 50, drag: 0.002, air: 0.0002, rough: false }, tune = { power: 7.4, idle: 0.5, vtop: 50 }; // the sedan, rated 180
  const fast = car(); let s; for (let t = 0; t < 45 * 60; t++) s = step(fast, { up: true }, 1 / 60, tarmac, tune);
  assert.ok(fast.v > 44, 'within about 5% of the rated 50 m/s: ' + fast.v);
  assert.ok(fast.v <= tune.vtop, 'never past the clamp: ' + fast.v);
});

test('brakes, stops dead when coasting slowly, then reverses up to 9 m/s', () => {
  const st = car(); drive(st, { up: true }, 5);
  let s = step(st, { dn: true }, 1 / 60, ROAD, TUNE);
  assert.ok(s.braking && !s.reversing);
  drive(st, {}, 120); assert.equal(st.v, 0, 'coasts to a stop');
  s = drive(st, { dn: true }, 10);
  assert.equal(st.v, -9); assert.ok(s.reversing && !s.braking);
});

test('steering left turns the heading up, and the car leans into the turn', () => {
  const st = car(); drive(st, { up: true }, 3); drive(st, { up: true, lf: true }, 1);
  assert.ok(st.h > 0.3 && st.steer > 0, 'heading ' + st.h);
  assert.ok(st.pos.z < 0, 'heading > 0 moves toward -z');
  assert.ok(st.roll > 0);
});

test('a refused move leaves the car where it was', () => {
  const st = car(); drive(st, { up: true }, 2);
  const { x, z } = st.pos, h = st.h, seen = [], v = st.v;
  const r = step(st, { up: true }, 1 / 60, ROAD, TUNE, (nx, nz, nh) => { seen.push([nx, nz, nh]); return 'stop'; });
  assert.deepEqual([st.pos.x, st.pos.z, st.h], [x, z, h]);
  assert.ok(seen.length === 1 && seen[0][0] > x, 'collide sees the move ahead');
  assert.ok(r.blocked && Math.abs(r.impact - v) < 1e-9, 'blocked at full speed');
});

test('a wall at a shallow angle is glanced off: the car slides along it, keeping most of its speed', () => {
  const wall = (x, z) => z < 0.268 * (x - 5); // 15° across the path, from x = 5
  const st = { ...car(), v: 15 }; let impacts = 0, first = 0;
  for (let i = 0; i < 60; i++) { const r = step(st, { up: true }, 1 / 60, ROAD, TUNE, wall); if (r.impact) { impacts++; first ||= r.impact; } assert.ok(!r.blocked, 'never stopped dead'); }
  assert.ok(impacts > 0 && first < 15 * 0.5, 'hit glancingly: ' + first);
  assert.ok(st.v > 15 * 0.75, 'keeps its speed: ' + st.v);
  assert.ok(st.pos.z > 0.5 && !wall(st.pos.x, st.pos.z), 'moved along the wall, outside it');
});

test('a wall square across the path stops the car: blocked, at full speed', () => {
  const st = { ...car(), v: 15 }, r = step(st, { up: true }, 1 / 60, ROAD, TUNE, x => x > 0.1);
  assert.ok(r.blocked && r.impact === 15 && st.pos.x === 0);
});

test('smooth ground gives the same result every time; rough ground shakes the pitch', () => {
  const a = car(), b = car(); drive(a, { up: true, rt: true }, 4); drive(b, { up: true, rt: true }, 4);
  assert.deepEqual(a, b);
  const r = Math.random; let calls = 0; Math.random = () => (calls++, 0.9);
  try { drive(car(), { up: true }, 4, GRASS); } finally { Math.random = r; }
  assert.ok(calls > 0);
});

test('gear shows R only when actually rolling backwards, else the gear', () => {
  const kmh = {}, gear = {};
  speedHud(kmh, gear, { v: -3 }, { reversing: true }); assert.deepEqual([kmh.textContent, gear.textContent], [11, 'R']);
  speedHud(kmh, gear, { v: 0 }, { reversing: true }); assert.equal(gear.textContent, 'N');
  speedHud(kmh, gear, { v: 12 }, { reversing: false }); assert.deepEqual([kmh.textContent, gear.textContent], [43, 'D']);
  speedHud(kmh, gear, { v: 12, gear: 3 }, { reversing: false }); assert.equal(gear.textContent, 'D3', 'the gear it is in');
});

const WET = { ...ROAD, grip: 0.65 }, SNOW = { ...ROAD, grip: 0.45 };
function brakeFrom(v, surf) { const st = { ...car(), v }; let n = 0; while (st.v > 0 && n++ < 1000) step(st, { dn: true }, 1 / 60, surf, TUNE); return st.pos.x; }
function corner(kmh, surf) { // full lock from kmh until the car is moving at right angles to where it started
  const st = { ...car(), v: kmh / 3.6 }; let slip = 0, n = 0;
  while (Math.abs(st.h + (st.slip || 0)) < Math.PI / 2 && n++ < 900) { step(st, { lf: true }, 1 / 60, surf, TUNE); slip = Math.max(slip, Math.abs(st.slip)); }
  return { ahead: st.pos.x, slip, st };
}

test('dry ground is the same with or without a grip; held keys corner inside the grip and never slide', () => {
  const a = car(), b = car(), k = { up: true, lf: true };
  drive(a, k, 6); drive(b, k, 6, { ...ROAD, grip: 1 });
  assert.deepEqual(a, b); assert.equal(a.slip, 0);
  for (const kmh of [30, 50, 90]) {
    const st = { ...car(), v: kmh / 3.6 }; let worst = 0;
    for (let i = 0; i < 90; i++) { const h = st.h; step(st, { lf: true, up: true }, 1 / 60, ROAD, TUNE); worst = Math.max(worst, st.v * (st.h - h) * 60); }
    assert.ok(worst <= 15 && Math.abs(st.slip) < 1e-9, kmh + ' km/h: ' + worst.toFixed(1) + ' m/s² sideways, slip ' + st.slip);
  }
});

test('the handbrake throws the car into a slide; holding the throttle keeps it going; letting go catches it', () => {
  const st = { ...car(), v: 50 / 3.6, slip: 0 }; let t = 0;
  while (Math.abs(st.slip) < 0.4 && t < 0.7) { step(st, { lf: true, hb: true }, 1 / 60, ROAD, TUNE); t += 1 / 60; }
  assert.ok(Math.abs(st.slip) >= 0.4, 'slides within 0.7 s: ' + st.slip);
  const drift = { ...st, pos: { ...st.pos } }, v0 = drift.v; drive(drift, { up: true, lf: true }, 1);
  assert.ok(Math.abs(drift.slip) > 0.15 && drift.v > 0.7 * v0, 'power keeps the drift: slip ' + drift.slip + ', ' + drift.v + ' of ' + v0);
  drive(st, {}, 1.5); assert.ok(Math.abs(st.slip) < 0.02, 'caught: ' + st.slip);
});

test('the body rocks on springs: braking to a stop pitches forward, overshoots back, then settles', () => {
  const st = { ...car(), v: 50 / 3.6 }; let fwd = 0, back = 0;
  while (st.v > 0) { step(st, { dn: true }, 1 / 60, ROAD, TUNE); fwd = Math.min(fwd, st.pitch); }
  for (let i = 0; i < 72; i++) { step(st, {}, 1 / 60, ROAD, TUNE); back = Math.max(back, st.pitch); }
  assert.ok(fwd < -0.02 && back > 0.002, 'dives ' + fwd + ', rocks back ' + back);
  assert.ok(Math.abs(st.pitch) < 0.002, 'settles: ' + st.pitch);
});

test('less grip: longer braking, a slower start on snow', () => {
  const dry = brakeFrom(13.9, ROAD), wet = brakeFrom(13.9, WET), snow = brakeFrom(13.9, SNOW);
  assert.ok(dry > 6 && dry < 10, 'dry ' + dry);
  assert.ok(wet > dry * 1.35 && snow > dry * 1.9, 'wet ' + wet + ', snow ' + snow);
  const t = surf => { const st = car(); let n = 0; while (st.v < 13.9) { step(st, { up: true }, 1 / 60, surf, TUNE); n++; } return n / 60; };
  assert.ok(t(SNOW) > t(ROAD) * 1.3, 'snow pulls away slower');
});

test('wet corners hold at town speeds; faster, the car eases into a slide wide and recovers', () => {
  const slow = corner(25, WET), dry = corner(25, ROAD);
  assert.equal(slow.slip, 0); assert.ok(Math.abs(slow.ahead - dry.ahead) < 1e-6, 'same line as dry');
  const fast = corner(70, WET), dryFast = corner(70, ROAD);
  assert.ok(fast.slip > 0.08 && fast.slip < 0.3, 'slides a little, nowhere near the 0.65 rad cap: ' + fast.slip);
  assert.ok(fast.ahead > dryFast.ahead + 2, 'runs wide');
  assert.ok(fast.st.v < dryFast.st.v, 'sliding scrubs speed');
  assert.ok(corner(40, SNOW).slip > corner(40, WET).slip + 0.1 && corner(30, WET).slip < 0.1, 'snow slides sooner; wet holds at 30');
  const st = fast.st; drive(st, {}, 2, WET);
  assert.ok(Math.abs(st.slip) < 0.02, 'lets go: moving where it points again: ' + st.slip);
});

test('a held corner on a loose road builds its slide gradually instead of snapping to the cap', () => {
  for (const surf of [WET, SNOW]) for (const kmh of [45, 70]) {
    const st = { ...car(), v: kmh / 3.6 }; let last = 0, jump = 0, most = 0;
    for (let i = 0; i < 240; i++) { step(st, { lf: true }, 1 / 60, surf, TUNE); const s = Math.abs(st.slip || 0); jump = Math.max(jump, s - last); last = s; most = Math.max(most, s); }
    assert.ok(jump < 0.006, surf.grip + ' at ' + kmh + ' km/h: grew ' + jump + ' rad in a frame');
    assert.ok(most < (surf === WET ? 0.3 : 0.6), surf.grip + ' at ' + kmh + ' km/h: ' + most + ' rad');
  }
});

test('the engine and the corner share one lot of grip: a strong engine pulls less at full lock', () => {
  const surf = { ...ROAD, vmax: 100 }, strong = { ...TUNE, power: 30, vtop: 60 }, v = 30;
  const lock = Math.atan(LOCK * 15 * 2.63 / (v * v));
  const pull = turn => {
    const st = { ...car(), v, steer: turn ? lock : 0 };
    step(st, turn ? { up: true, steer: 1 } : { up: true }, 1 / 60, surf, strong);
    return st.v - v;
  };
  assert.ok(pull(false) > 0.13, 'straight: ' + pull(false));
  assert.ok(pull(true) > pull(false) * 0.5 && pull(true) < pull(false) * 0.75, 'cornering: ' + pull(true) + ' of ' + pull(false));
});

test('weight moves forward under the brakes and back under power, turning the car in or washing it out', () => {
  const v = 20, lock = Math.atan(LOCK * 15 * 2.63 / (v * v));
  const turn = keys => {
    const st = { ...car(), v, steer: lock, brake: keys.dn ? 1 : 0 }; // the brake is held, not just tapped
    for (let i = 0; i < 18; i++) step(st, { steer: 1, ...keys }, 1 / 60, ROAD, TUNE);
    return st;
  };
  const coast = turn({}), braking = turn({ dn: true }), powered = turn({ up: true });
  assert.ok(braking.h > coast.h + 0.01, 'brake rotates: ' + braking.h + ' vs ' + coast.h);
  assert.ok(powered.h < coast.h - 0.003, 'power understeers: ' + powered.h + ' vs ' + coast.h);
  assert.ok(braking.slip < -0.02 && braking.h + braking.slip < coast.h - 0.01, 'the path washes wide while the body turns in');
});

test('a slide left over when the ground dries is caught quickly', () => {
  const st = corner(70, WET).st; assert.ok(st.slip);
  drive(st, {}, 0.5); assert.ok(Math.abs(st.slip) < 0.05, 'caught: ' + st.slip);
});

test('better brakes stop the car shorter', () => {
  const stopAt = brake => { const st = { ...car(), v: 13.9 }; let n = 0; while (st.v > 0 && n++ < 1000) step(st, { dn: true }, 1 / 60, ROAD, { ...TUNE, brake }); return st.pos.x; };
  assert.ok(stopAt(1.25) < stopAt(1) * 0.85 && stopAt(1.25) > stopAt(1) * 0.7, stopAt(1) + ' → ' + stopAt(1.25));
  assert.equal(stopAt(undefined), stopAt(1), 'stock brakes when the tune says nothing');
});

// ---- chase camera ----
function camRig() {
  const P = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; }, clone() { return P(this.x, this.y, this.z); }, copy(o) { return this.set(o.x, o.y, o.z); } });
  const camera = { position: P(), look: null, fov: 0, nod: 0, roll: 0, lookAt(x, y, z) { this.look = typeof x === 'object' ? { x: x.x, y: x.y, z: x.z } : { x, y, z }; this.nod = this.roll = 0; }, rotateX(a) { this.nod += a; }, rotateZ(a) { this.roll += a; }, updateProjectionMatrix() { } };
  return { camera, cam: chaseCamera(camera, {}), back: st => Math.hypot(camera.position.x - st.pos.x, camera.position.z - st.pos.z),
    view: () => Math.atan2(-(camera.look.z - camera.position.z), camera.look.x - camera.position.x) };
}
function ride(cam, st, seconds, occluded) { for (let t = 0; t < seconds * 60; t++) { st.pos.x += Math.cos(st.h + st.slip) * st.v / 60; st.pos.z -= Math.sin(st.h + st.slip) * st.v / 60; cam.update(st, 0, 1 / 60, occluded); } }

test('the chase camera keeps its distance at speed instead of falling behind', () => {
  const { cam, back } = camRig(), st = { ...car(), slip: 0 };
  cam.reset(st); ride(cam, st, 1); const rest = back(st);
  st.v = 30; ride(cam, st, 2);
  assert.ok(rest > 7.5 && rest < 8.1, 'rest ' + rest);
  assert.ok(back(st) <= rest && back(st) > rest - 1.1, 'at 30 m/s ' + back(st)); // was about 16 m
});

test('the chase camera trembles a few centimetres at speed, not at town pace', () => {
  const spread = v => { const { camera, cam } = camRig(), st = { ...car(), v, slip: 0 }; cam.reset(st); ride(cam, st, 1); let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 60; i++) { ride(cam, st, 1 / 60); lo = Math.min(lo, camera.position.y); hi = Math.max(hi, camera.position.y); } return hi - lo; };
  assert.ok(spread(6) < 1e-9, 'still at 6 m/s ' + spread(6));
  assert.ok(spread(40) > 0.04 && spread(40) < 0.15, 'at 40 m/s ' + spread(40));
});

test('a rough road shakes the chase camera from walking pace; smooth asphalt leaves it to the speed tremble', () => {
  const spread = (v, bumps) => { const { camera, cam } = camRig(), st = { ...car(), v, slip: 0 }; cam.reset(st); let lo = Infinity, hi = -Infinity, nod = 0;
    for (let i = 0; i < 120; i++) { st.pos.x += v / 60; cam.update(st, 0, 1 / 60, undefined, undefined, bumps); if (i >= 60) { lo = Math.min(lo, camera.position.y); hi = Math.max(hi, camera.position.y); nod = Math.max(nod, Math.abs(camera.nod)); } }
    return { y: hi - lo, nod }; };
  assert.equal(spread(6, 0).y, 0, 'asphalt at 6 m/s');
  const cobbles = spread(6, 0.95); assert.ok(cobbles.y > 0.015 && cobbles.y < 0.06 && cobbles.nod > 0, 'cobbles at 6 m/s ' + cobbles.y);
  assert.ok(spread(6, 0.72).y < cobbles.y, 'gravel less than cobbles');
  assert.equal(spread(0, 1).y, 0, 'standing still off the road');
  assert.ok(spread(40, 1).y > spread(40, 0).y + 0.04, 'off the road at speed ' + spread(40, 1).y + ' against ' + spread(40, 0).y);
});

test('in a slide the chase camera turns towards the path', () => {
  const { cam, view } = camRig(), st = { ...car(), v: 15, slip: 0.4 };
  cam.reset(st); ride(cam, st, 1);
  assert.ok(Math.abs(view() - 0.4) < 0.12 && view() > 0.25, 'view ' + view());
});

test('the chase camera gathers pace into a turn: it hardly moves the first frame, has caught up in half a second, and trails a steady corner as before', () => {
  const { camera, cam } = camRig(), st = { ...car(), v: 5, slip: 0 }, boom = () => Math.atan2(camera.position.z - st.pos.z, st.pos.x - camera.position.x);
  cam.reset(st); ride(cam, st, 1); st.h = 0.3; ride(cam, st, 1 / 60);
  assert.ok(boom() > 0 && boom() < 0.01, 'first frame ' + boom()); // the old follow went 0.024 at once
  ride(cam, st, 0.5); assert.ok(boom() > 0.28, 'half a second ' + boom());
  for (let i = 0; i < 180; i++) { st.h += 0.4 / 60; ride(cam, st, 1 / 60); }
  assert.ok(Math.abs(st.h - boom() - 0.08) < 0.01, 'trails a 0.4 rad/s corner by ' + (st.h - boom())); // 0.4 / 5, as the old follow
});

test('the chase camera leans into a corner, not on the straight, and the other way round a right-hander', () => {
  const roll = turn => { const { camera, cam } = camRig(), st = { ...car(), v: 20, slip: 0 }; cam.reset(st);
    for (let i = 0; i < 120; i++) { st.h += turn / 60; ride(cam, st, 1 / 60); } return camera.roll; };
  assert.ok(Math.abs(roll(0)) < 1e-12);
  const left = roll(0.4); // 8 m/s² sideways
  assert.ok(left > 0.025 && left < 0.04, 'left ' + left);
  assert.ok(Math.abs(roll(-0.4) + left) < 1e-9, 'right ' + roll(-0.4));
});

test('fields of view are kept on a 16:10 window; any other screen sees across its long side what 16:10 sees across', () => {
  const across = (fov, a) => 2 * Math.atan(Math.tan(fov * Math.PI / 360) * a) * 180 / Math.PI, wide = across(58, 1.6);
  assert.ok(Math.abs(fovFor(58, 1.6) - 58) < 1e-9 && Math.abs(fovFor(58) - 58) < 1e-9);
  assert.ok(Math.abs(across(fovFor(58, 2.17), 2.17) - wide) < 1e-9, 'a 19.5:9 phone on its side');
  assert.ok(Math.abs(fovFor(58, 0.46) - wide) < 1e-9 && across(fovFor(58, 0.46), 0.46) > 43, 'a phone held upright sees ' + across(fovFor(58, 0.46), 0.46) + '° across');
});

test('the chase camera pulls in at once in front of an occluder and eases back out', () => {
  const { cam, back } = camRig(), st = { ...car(), slip: 0 };
  cam.reset(st); ride(cam, st, 1);
  const pole = (x, z) => Math.hypot(x + 5, z) < 0.5;
  ride(cam, st, 1 / 60, pole); assert.ok(back(st) < 4.7, 'first frame ' + back(st));
  ride(cam, st, 0.3, pole); assert.ok(Math.abs(back(st) - 4.2) < 0.1, 'settled ' + back(st));
  ride(cam, st, 0.1); assert.ok(back(st) < 5.2, 'still close after 0.1 s ' + back(st));
  ride(cam, st, 3); assert.ok(back(st) > 7.5, 'back out ' + back(st));
});

// ---- gamepad: analogue steer, throttle and brake (gamepad.js → readKeys(keys, pad)) ----
const PAD = { steer: 0, thr: 0, brk: 0, hb: false };
test('readKeys merges a pad; held keys override it at full; no pad gives the keys alone', () => {
  assert.deepEqual(readKeys({ ArrowUp: true }), readKeys({ ArrowUp: true }, null));
  const k = readKeys({}, { ...PAD, steer: -0.4, thr: 0.6, hb: true });
  assert.deepEqual([k.up, k.dn, k.hb, k.steer, k.thr, k.brk], [true, false, true, -0.4, 0.6, 0]);
  const both = readKeys({ ArrowUp: true, ArrowLeft: true, ArrowDown: true }, { ...PAD, steer: -0.4, thr: 0.3, brk: 0.2 });
  assert.deepEqual([both.steer, both.thr, both.brk, both.lf], [undefined, 1, 1, true]);
});

test('a full pad corners like a held key, but at once; an idle one is like no keys', () => {
  const a = car(), b = car(), c = car(), d = car(); a.v = b.v = 14;
  step(a, readKeys({ ArrowLeft: true }), 1 / 60, ROAD, TUNE); step(b, readKeys({}, { ...PAD, steer: 1 }), 1 / 60, ROAD, TUNE);
  assert.ok(b.steer > 5 * a.steer && a.steer > 0, 'the stick turns at once, the key eases in: ' + b.steer + ' vs ' + a.steer);
  drive(a, readKeys({ ArrowLeft: true }), 1.5); drive(b, readKeys({}, { ...PAD, steer: 1 }), 1.5);
  assert.ok(Math.abs(a.steer - b.steer) < 0.002, 'held, both reach the same lock: ' + a.steer + ' vs ' + b.steer);
  c.v = d.v = 10; drive(c, readKeys({}), 3); drive(d, readKeys({}, PAD), 3);
  assert.deepEqual(c, d);
});

test('a tapped key nudges the car; a held one turns in over a fraction of a second, slower at speed', () => {
  const after = (kmh, s) => { const st = { ...car(), v: kmh / 3.6 }; for (let t = 0; t < s; t += 1 / 60) step(st, { lf: true, up: true }, 1 / 60, ROAD, TUNE); return st; };
  const share = st => st.steer / Math.min(steerGeo(st.v), Math.atan(LOCK * 15 * 2.63 / (st.v * st.v))); // of the whole lock at its speed
  for (const kmh of [20, 50, 90]) {
    assert.ok(share(after(kmh, 0.1)) < 0.25, kmh + ' km/h: a tap is a nudge, ' + share(after(kmh, 0.1)));
    assert.ok(share(after(kmh, 1.2)) > 0.97, kmh + ' km/h: held, the whole lock, ' + share(after(kmh, 1.2)));
  }
  assert.ok(share(after(20, 0.3)) > share(after(90, 0.3)) + 0.2, 'quicker at a crawl than at speed');
  const st = after(50, 0.3), k = st.steer; step(st, {}, 1 / 60, ROAD, TUNE); step(st, {}, 1 / 60, ROAD, TUNE);
  assert.ok(st.steer < 0.8 * k, 'let go, it comes back quickly');
  const back = { ...after(50, 0.3) }; step(back, { lf: true }, 1 / 60, ROAD, TUNE); step(back, { rt: true }, 1 / 60, ROAD, TUNE);
  assert.ok(back.steerT < 0, 'the other way starts its own ramp');
});

test('half stick turns about half as fast; half throttle and brake pull about half as hard', () => {
  const yaw = steer => { const st = { ...car(), v: 10 }; drive(st, { steer }, 1); const h = st.h; step(st, { steer }, 1 / 60, ROAD, TUNE); return st.h - h; };
  const r = yaw(0.5) / yaw(1); assert.ok(r > 0.42 && r < 0.58, 'yaw ratio ' + r);
  const dv = k => { const st = { ...car(), v: 10 }; step(st, k, 1 / 60, ROAD, TUNE); return st.v - 10; }, coast = dv({});
  const gas = (dv({ up: true, thr: 0.5 }) - coast) / (dv({ up: true }) - coast), brake = (dv({ dn: true, brk: 0.5 }) - coast) / (dv({ dn: true }) - coast);
  assert.ok(Math.abs(gas - 0.5) < 0.05 && Math.abs(brake - 0.5) < 0.05, 'gas ' + gas + ', brake ' + brake);
});

test('before the start the camera orbits the car, 7 to 11 m out and 1.6 to 4.5 m up, looking at it', () => {
  const { camera, cam, back } = camRig(), st = { ...car(), pos: { x: 5, z: -3 } };
  for (let t = 0; t < 60; t += 0.7) {
    cam.orbit(st, t); const d = back(st);
    assert.ok(d >= 7 - 1e-9 && d <= 11 + 1e-9 && camera.position.y >= 1.6 - 1e-9 && camera.position.y <= 4.5 + 1e-9, t + ': ' + d + ', ' + camera.position.y);
    assert.deepEqual([camera.look.x, camera.look.z], [5, -3]);
  }
});

test('opposite headings on the same hill change coasting speed in opposite directions', () => {
  const hill = { ...ROAD, height: x => 50 + 0.15 * x };
  const uphill = { ...car(), v: 12 }, downhill = { ...car(), v: 12, h: Math.PI };
  drive(uphill, {}, 2, hill);
  drive(downhill, {}, 2, hill);
  assert.ok(uphill.v < 10 && downhill.v > 13);
  assert.equal(drive(car(), { hb: true }, 2, hill).reversing, false);
});

test('a sedan facing across the slope banks toward the low side', async () => {
  const { groundPose } = await import('../car-ground.js');
  const height = (x, z) => 41 + x * 0.2 - z * 0.12;
  for (const h of [0, Math.PI / 2, Math.PI, 1.213]) {
    const p = groundPose(height, -20, 35, h);
    assert.equal(p.y, height(-20, 35));
    const forward = Math.tan(p.pitch) / Math.cos(p.roll);
    const sideways = -Math.tan(p.roll);
    assert.ok(Math.abs(forward - (0.2 * Math.cos(h) + 0.12 * Math.sin(h))) < 1e-10);
    assert.ok(Math.abs(sideways - (0.2 * Math.sin(h) - 0.12 * Math.cos(h))) < 1e-10);
  }
});

test('a tap on the brake slows gently; held, the brakes build to full in a quarter of a second', () => {
  const st = { ...car(), v: 15 }, at = [];
  for (let i = 0; i < 30; i++) { const v = st.v; step(st, { dn: true }, 1 / 60, ROAD, TUNE); at.push((v - st.v) * 60); }
  assert.ok(at[0] < 0.5 * at[29], 'first ' + at[0] + ', held ' + at[29]);
  assert.ok(at[29] > 12 && at[29] < 15, 'full: ' + at[29] + ' m/s²');
});

test('lifting off, the engine brakes the car: harder in a low gear', () => {
  const coast = gear => { const st = { ...car(), v: 8, gear, rpm: 2500 }; step(st, {}, 1 / 60, ROAD, TUNE); return (8 - st.v) * 60; };
  assert.ok(coast(2) > coast(3) + 0.1, coast(2) + ' vs ' + coast(3) + ' m/s²');
});

test('the body outline turns with the car; a start spot needs room to drive off, not just room to stand', () => {
  const wall = (x, z) => x > 5 && 'wall'; // a wall across the way east, from x = 5
  assert.equal(bodyHit(0, 0, 0, wall), null, 'the car at the origin facing east stops 2.2 m short of x = 5');
  assert.equal(bodyHit(3, 0, 0, wall), 'wall', 'its front bumper reaches 5.2');
  assert.equal(bodyHit(3, 0, Math.PI / 2, wall), null, 'turned north it is 1.7 m wide across x, clear of it');
  const solid = (x, z, h) => !!bodyHit(x, z, h, wall);
  assert.equal(roomAhead(0, 0, 0, solid), false, 'facing the wall: free to stand, not to drive off');
  assert.equal(roomAhead(0, 0, Math.PI, solid), true, 'facing away');
  assert.equal(roomAhead(-20, 0, 0, solid), true, 'far enough back');
});

test('a downloaded car can bring its own, longer outline to collisions', () => {
  const wall = x => x > 2.35 && 'wall', long = [[2.5, 0.9], [2.5, -0.9], [-2.5, 0.9], [-2.5, -0.9]];
  assert.equal(bodyHit(0, 0, 0, wall), null, 'the sedan’s nose (2.2 m) stops short');
  assert.equal(bodyHit(0, 0, 0, wall, long), 'wall', 'a 5 m car reaches it');
});

test('headlights light the road ahead as before, but nothing right in front of the car blazes', () => {
  const lamp = () => ({ decay: 2, intensity: 0, visible: false }), C = { lights: { low: [lamp(), lamp()], high: [lamp(), lamp()] } };
  setBeams(C, true, true);
  const at = (l, d) => l.intensity / d ** l.decay, [lo, hi] = [C.lights.low[0], C.lights.high[0]];
  assert.ok(Math.abs(at(lo, 15) - 260 / 15 ** 2) < 0.05 && Math.abs(at(hi, 25) - 900 / 25 ** 2) < 0.05, 'the same at 15 m (low) and 25 m (high)');
  assert.ok(at(lo, 3) + at(hi, 3) < (260 + 900) / 9 / 4, 'at 3 m a quarter of the old light or less: ' + (at(lo, 3) + at(hi, 3)));
  setBeams(C, true, false);
  assert.ok(lo.visible && lo.intensity === BEAMS.low && !hi.visible && hi.intensity === 0);
});

test('pale paints reflect less sky, and Factory puts the original finish back', () => {
  const colour = { v: 0x7a0f1c, clone() { return { v: this.v, copy(o) { this.v = o.v; } }; }, set(h) { this.v = h; }, copy(o) { this.v = o.v; } };
  const paint = { color: colour, map: null, envMapIntensity: 1.1, clearcoat: 1 }, C = { paint };
  repaint(C, '#e9ebea');
  assert.ok(paint.envMapIntensity < 0.7 && paint.clearcoat < 0.8, 'a white car tones down the sun glint');
  repaint(C, '#1e365f');
  assert.equal(paint.envMapIntensity, 1.1, 'a dark paint keeps the shiny finish');
  repaint(C, null);
  assert.equal(paint.envMapIntensity, 1.1); assert.equal(paint.clearcoat, 1); assert.equal(paint.color.v, 0x7a0f1c);
});

const lampRig = C => ({ C, car: { position: { set() { } }, rotation: { set() { } } }, wheels: [], swFace: null });
const lampMat = () => ({ emissive: { v: 0xff2010, set(x) { this.v = x; } }, emissiveIntensity: 0 });
const lampSt = () => ({ pos: { x: 0, z: 0 }, h: 0, roll: 0, pitch: 0, steer: 0, spin: 0 });

test('a lamp shared by the brake and reverse lights glows red to stop and white to back up', () => {
  const C = { headMat: lampMat(), tailMat: lampMat(), cbrakeMat: lampMat(), revMat: lampMat(), brakeRevMat: lampMat() }, rig = lampRig(C), st = lampSt();
  const light = s => syncCar(rig, st, s, false);
  light({}); assert.equal(C.brakeRevMat.emissiveIntensity, 0);
  light({ braking: true }); assert.equal(C.brakeRevMat.emissiveIntensity, LAMPS.brake); assert.equal(C.brakeRevMat.emissive.v, 0xff2010);
  light({ reversing: true }); assert.equal(C.brakeRevMat.emissiveIntensity, LAMPS.reverse); assert.equal(C.brakeRevMat.emissive.v, 0xffffff);
  light({ braking: true, reversing: true }); assert.equal(C.brakeRevMat.emissiveIntensity, LAMPS.brake); assert.equal(C.brakeRevMat.emissive.v, 0xff2010);
});

test('tail lamps stay red and well under the brakes, running lights are always on, headlamps follow the switch', () => {
  assert.ok(LAMPS.tail <= 1 && LAMPS.brake >= 4 * LAMPS.tail, 'ACES keeps a tail at 0.9 red; the brakes stand out');
  const C = { headMat: lampMat(), drlMat: lampMat(), tailMat: lampMat(), cbrakeMat: lampMat(), revMat: lampMat() }, rig = lampRig(C), st = lampSt();
  syncCar(rig, st, {}, false);
  assert.deepEqual([C.headMat, C.drlMat, C.tailMat, C.cbrakeMat].map(m => m.emissiveIntensity), [0, LAMPS.drl, 0, 0], 'by day: only the running lights');
  syncCar(rig, st, {}, true);
  assert.deepEqual([C.headMat, C.tailMat, C.cbrakeMat].map(m => m.emissiveIntensity), [LAMPS.head, LAMPS.tail, 0], 'headlights on: the tails too');
  syncCar(rig, st, { braking: true }, true);
  assert.deepEqual([C.tailMat, C.cbrakeMat].map(m => m.emissiveIntensity), [LAMPS.brake, LAMPS.brake]);
});

test('a downloaded car, whose centre brake light is its tail lamp, still lights its tails with the headlights', () => {
  const tail = lampMat(), C = { headMat: lampMat(), tailMat: tail, cbrakeMat: tail, revMat: {} }, rig = lampRig(C), st = lampSt();
  syncCar(rig, st, {}, true); assert.equal(tail.emissiveIntensity, LAMPS.tail);
  syncCar(rig, st, { braking: true }, true); assert.equal(tail.emissiveIntensity, LAMPS.brake);
  syncCar(rig, st, {}, false); assert.equal(tail.emissiveIntensity, 0);
});

test('C cycles four cameras; the bumper one sits low on the nose and looks down the road', () => {
  assert.deepEqual(CAMERAS, ['Chase', 'Driver', 'Bumper', 'Cinematic']);
  assert.deepEqual([0, 1, 2, 3].map(m => nextCamera(m)), [1, 2, 3, 0], 'C goes round all four');
  assert.deepEqual([0, 1, 2, 3].map(m => nextCamera(m, false)), [2, 2, 3, 0], 'a car with no cabin skips Driver');
  const { camera } = camRig(), st = { ...car(), pos: { x: 10, z: 4 }, slip: 0 };
  const body = { updateMatrixWorld() { }, localToWorld: v => v.set(v.x + st.pos.x, v.y, v.z + st.pos.z) }; // (heading 0)
  chaseCamera(camera, body).update(st, 2, 1 / 60);
  assert.ok(Math.abs(camera.position.x - 12.3) < 1e-9 && camera.position.y < 0.7 && camera.look.x > 30 && Math.abs(camera.look.z - 4) < 1e-9);
});

test('the cinematic camera waits by the road ahead, follows the car past it, then moves on ahead', () => {
  const { camera, cam } = camRig(), st = { ...car(), v: 15, slip: 0 };
  const go = (s, occluded) => { for (let i = 0; i < s * 60; i++) { st.pos.x += st.v / 60; cam.update(st, 3, 1 / 60, occluded); } };
  const wall = (x, z) => Math.hypot(x - 30, z - 5) < 1; // the first choice of spot is inside something
  cam.update(st, 3, 1 / 60, wall);
  const at = { ...camera.position };
  assert.ok(Math.abs(at.x - 30) < 1e-9 && Math.abs(at.z + 5) < 1e-9 && at.y > 1, 'by the road 30 m ahead, on the open side');
  go(4, wall); // 60 m: past it and 30 m on
  assert.equal(camera.position.x, at.x, 'still there while the car is within 45 m');
  assert.ok(Math.abs(camera.look.x - st.pos.x) < 1e-9, 'looking at the car');
  go(1.2, wall);
  assert.ok(camera.position.x > st.pos.x, 'moved on ahead of the car');
  const was = camera.position.x, house = (x, z) => x > st.pos.x + 2 && x < st.pos.x + 20 && Math.abs(z) < 3; // something between it and the car
  go(0.3, house); assert.equal(camera.position.x, was, 'a moment out of sight is fine');
  go(0.3, house); assert.ok(camera.position.x !== was, 'longer, and it finds a new spot');
});

test('free look swings the chase boom into its new sightline and checks that side for obstacles', () => {
  const { cam, camera, back } = camRig(), st = car();
  cam.reset(st);
  cam.update(st, 0, 1 / 60, undefined, { yaw: Math.PI / 2, pitch: 0.4 });
  assert.ok(camera.position.z > 6 && camera.position.y > 4);
  assert.ok(Math.abs(camera.look.x) < 1e-6 && Math.abs(camera.look.z) < 1e-6);
  cam.update(st, 0, 1 / 60, (x, z) => z > 4, { yaw: Math.PI / 2, pitch: 0.4 });
  assert.ok(back(st) < 4);
});

test('a driver or bumper glance turns the view while the camera stays mounted to the car', () => {
  const body = { updateMatrixWorld() {}, localToWorld: point => point };
  for (const mode of [1, 2]) {
    const { camera } = camRig(), cam = chaseCamera(camera, body), st = car();
    cam.update(st, mode, 1 / 60);
    const start = { ...camera.position };
    cam.update(st, mode, 1 / 60, undefined, { yaw: -Math.PI / 2, pitch: 0.3 });
    assert.deepEqual(camera.position, start);
    assert.ok(camera.look.z > 17 && camera.look.y > 4);
  }
});

// ---- driving feel: the brake hold, the pad's counter-steer, the body's lurch, resets and the camera's kick ----
test('braked to a stop, the brake holds the car: it backs up once pressed again, or held for half a second', () => {
  const st = { ...car(), v: 8 }; let s, n = 0;
  while (st.v > 0 && n++ < 600) s = step(st, { dn: true }, 1 / 60, ROAD, TUNE);
  s = drive(st, { dn: true }, 0.3); assert.equal(st.v, 0, 'held at the stop'); assert.ok(s.braking && !s.reversing, 'brake lights on while held');
  drive(st, { dn: true }, 0.4); assert.ok(st.v < -0.5, 'held on, it backs up: ' + st.v);
  const again = { ...car(), v: 8 }; n = 0; while (again.v > 0 && n++ < 600) step(again, { dn: true }, 1 / 60, ROAD, TUNE);
  drive(again, {}, 0.1); drive(again, { dn: true }, 0.25); assert.ok(again.v < -0.5, 'let go and pressed again, it backs up at once: ' + again.v);
  const hill = { ...ROAD, height: x => -0.1 * x }, held = { ...car(), v: 5 }; n = 0; // (downhill ahead: the brake holds it on the slope)
  while (held.v > 0 && n++ < 600) step(held, { dn: true }, 1 / 60, hill, TUNE);
  drive(held, { dn: true }, 0.3, hill); assert.equal(held.v, 0, 'held on a hill too');
});

test('a pad\'s centred stick gets the same counter-steer in a slide as no keys at all', () => {
  const slide = () => ({ ...car(), v: 14, slip: 0.5, h: 0.5 });
  const keys = slide(), pad = slide();
  step(keys, readKeys({}), 1 / 60, ROAD, TUNE); step(pad, readKeys({}, { steer: -0, thr: 0, brk: 0, hb: false }), 1 / 60, ROAD, TUNE);
  assert.ok(keys.steer > 0.01, 'the keys counter-steer: ' + keys.steer);
  assert.equal(pad.steer, keys.steer);
});

// ---- touch: the steering zone (touch.js steer() → readKeys(keys, pad, touch)) ----
test('readKeys takes the touch zone\'s steer: a held steering key overrides it, it overrides a pad, no finger leaves the pad', () => {
  assert.equal(readKeys({}, null, 0.5).steer, 0.5);
  assert.equal(readKeys({ ArrowLeft: true }, null, -0.5).steer, undefined);
  assert.equal(readKeys({}, { ...PAD, steer: -0.4 }, 0.5).steer, 0.5);
  assert.equal(readKeys({}, { ...PAD, steer: -0.4 }, undefined).steer, -0.4);
  assert.deepEqual(readKeys({ ArrowUp: true }, null, undefined), readKeys({ ArrowUp: true }));
});

test('in a slide, no finger on the touch zone or one near its middle gets the same counter-steer as no keys', () => {
  const slide = () => ({ ...car(), v: 14, slip: 0.5, h: 0.5 }), runs = [readKeys({}), readKeys({}, null), readKeys({}, null, 0), readKeys({}, null, 0.05)].map(k => { const st = slide(); step(st, k, 1 / 60, ROAD, TUNE); return st.steer; });
  assert.ok(runs[0] > 0.01, 'the keys counter-steer: ' + runs[0]);
  assert.deepEqual(runs, Array(4).fill(runs[0]));
  const steered = slide(); step(steered, readKeys({}, null, -0.5), 1 / 60, ROAD, TUNE);
  assert.ok(steered.steer < 0, 'a finger well off the middle steers its own way: ' + steered.steer);
});

test('a head-on hit dips the nose (backing into it, the tail); glancing off one side rocks the body', () => {
  const pitchAfter = v => { const st = { ...car(), v }; step(st, v > 0 ? { up: true } : { dn: true }, 1 / 60, ROAD, TUNE, () => true); let lo = 0, hi = 0;
    for (let i = 0; i < 20; i++) { step(st, {}, 1 / 60, ROAD, TUNE); lo = Math.min(lo, st.pitch); hi = Math.max(hi, st.pitch); } return { lo, hi }; };
  assert.ok(pitchAfter(15).lo < -0.04, 'nose dips: ' + pitchAfter(15).lo);
  assert.ok(pitchAfter(-5).hi > 0.01, 'tail dips: ' + pitchAfter(-5).hi);
  const st = { ...car(), v: 15, h: 0.3, pos: { x: 0, z: -0.04 } }; // heading into a wall along z = -0.05: only a move turned away clears it
  const r = step(st, { up: true }, 1 / 60, ROAD, TUNE, (x, z) => z < -0.05);
  assert.ok(!r.blocked && r.impact > 1 && Math.abs(st.rw) > 0.1, 'glanced at ' + r.impact + ', rocks: ' + st.rw);
});

test('a reset (stopCar) puts the gearbox back in first, so the car pulls away as from a fresh start', () => {
  const to50 = st => { let t = 0; while (st.v < 50 / 3.6 && t < 10) { step(st, { up: true }, 1 / 60, ROAD, TUNE); t += 1 / 60; } return t; };
  const fresh = to50(car()), st = car(); drive(st, { up: true }, 10); assert.ok(st.gear >= 3);
  stopCar(st); assert.deepEqual([st.v, st.steer, st.slip], [0, 0, 0]);
  assert.ok(Math.abs(to50(st) - fresh) < 0.05, 'after the reset ' + to50({ ...st }) + ' vs fresh ' + fresh);
});

test('a crash throws the chase camera towards the car, nodding down, and it springs back', () => {
  const { camera, cam, back } = camRig(), st = { ...car(), slip: 0 };
  cam.reset(st); ride(cam, st, 1); const rest = back(st);
  cam.kick(20); ride(cam, st, 0.1); const near = back(st), nod = camera.nod;
  assert.ok(near < rest - 0.1 && nod < -0.01, 'thrown in ' + (rest - near) + ' m, nod ' + nod);
  ride(cam, st, 1.5); assert.ok(Math.abs(back(st) - rest) < 0.01 && Math.abs(camera.nod) < 1e-3, 'back: ' + back(st));
});

test('the chase camera drops back under power and closes in under the brakes', () => {
  const at = acc => { const { cam, back } = camRig(), st = { ...car(), slip: 0, acc }; cam.reset(st); ride(cam, st, 2); return back(st); };
  assert.ok(at(6) > at(0) + 0.15 && at(-10) < at(0) - 0.25, [at(6), at(0), at(-10)].join(' / '));
});

test('a car\'s own handling: grip corners harder, steer turns tighter and quicker, roll leans further; stock is 1/1/1', () => {
  const k = { up: true, lf: true }, a = car(), b = car(); drive(a, k, 4); for (let i = 0; i < 240; i++) step(b, k, 1 / 60, ROAD, { ...TUNE, grip: 1, steer: 1, roll: 1 });
  assert.deepEqual(a, b, 'no factors drives exactly like the stock car (the test track)');
  const corner = tune => { const st = { ...car(), v: 60 / 3.6 }; let lat = 0, roll = 0; for (let i = 0; i < 180; i++) { const h = st.h; step(st, { lf: true }, 1 / 60, { ...ROAD, vmax: 60 / 3.6 }, { ...tune, power: 0 }); if (i > 90) { lat = Math.max(lat, st.v * (st.h - h) * 60); roll = Math.max(roll, Math.abs(st.roll)); } } return { lat, roll, slip: st.slip }; };
  const stock = corner(TUNE), grippy = corner({ ...TUNE, grip: 1.12 }), soft = corner({ ...TUNE, roll: 1.5 });
  assert.ok(grippy.lat > stock.lat * 1.08 && Math.abs(grippy.slip) < 1e-9, 'more grip corners harder, still without a slide: ' + grippy.lat + ' vs ' + stock.lat);
  assert.ok(Math.abs(soft.lat - stock.lat) < 1e-6 && soft.roll > stock.roll * 1.4, 'roll only leans the body: ' + soft.roll + ' vs ' + stock.roll);
  const crawl = tune => { const st = { ...car(), v: 4 }; for (let i = 0; i < 120; i++) step(st, { lf: true }, 1 / 60, ROAD, tune); return st.steer; };
  assert.ok(crawl({ ...TUNE, steer: 1.15 }) > crawl(TUNE) * 1.1 && crawl({ ...TUNE, steer: 0.8 }) < crawl(TUNE) * 0.85, 'steer sets the lock at a crawl: the turning circle');
  const turnIn = tune => { const st = { ...car(), v: 50 / 3.6 }; for (let i = 0; i < 18; i++) step(st, { lf: true }, 1 / 60, ROAD, tune); return st.steer; };
  assert.ok(turnIn({ ...TUNE, steer: 1.15 }) > turnIn(TUNE) * 1.15 && turnIn({ ...TUNE, steer: 0.8 }) < turnIn(TUNE) * 0.8, 'and how quickly a held key turns it in');
});

const flick = (tune = TUNE) => { const st = { ...car(), v: 60 / 3.6, slip: 0 }; for (let i = 0; i < 30; i++) step(st, { lf: true, hb: true }, 1 / 60, ROAD, tune); return st; };
const held = (st, k, s, tune = TUNE) => { for (let i = 0; i < s * 60; i++) step(st, k, 1 / 60, ROAD, tune); return st; };
test('a drift\'s angle follows the throttle: no fixed stop, wider on full power, tighter on part throttle, caught when let go', () => {
  const full = held(flick(), { lf: true, up: true }, 2), part = held(flick(), { lf: true, up: true, thr: 0.5 }, 2);
  assert.ok(Math.abs(full.slip) > 0.6 && Math.abs(full.slip) < 0.85, 'full power holds it wide: ' + full.slip);
  assert.ok(Math.abs(part.slip) < Math.abs(full.slip) - 0.15 && Math.abs(part.slip) > 0.2, 'part throttle holds it tighter: ' + part.slip);
  let most = 0; const long = flick(); for (let i = 0; i < 300; i++) { step(long, { lf: true, up: true }, 1 / 60, ROAD, TUNE); most = Math.max(most, Math.abs(long.slip)); }
  assert.ok(most <= 0.85 + 1e-9, 'never past the hard end: ' + most);
  assert.ok(Math.abs(held(full, {}, 1.5).slip) < 0.02, 'let go and it straightens');
});

test('the handbrake breaks the rear loose without stopping the car', () => {
  const st = { ...car(), v: 60 / 3.6 }; held(st, { hb: true }, 1);
  assert.ok(st.v * 3.6 > 35 && st.v * 3.6 < 45, '60 km/h, a second of handbrake: ' + st.v * 3.6);
  assert.ok(flick().v * 3.6 > 45, 'a flick into a corner keeps the speed for the drift: ' + flick().v * 3.6);
});

test('each car drifts like itself, and none slides on dry ground with the keys held', () => {
  const tuneOf = id => { const p = carProps(id); return { power: 7.4 * p.power, idle: 0.5, vtop: p.top, brake: p.brake, grip: p.grip, steer: p.steer, roll: p.roll }; };
  const angle = id => Math.abs(held(flick(tuneOf(id)), { lf: true, up: true }, 2, tuneOf(id)).slip);
  assert.ok(angle('volvo') > angle('vaz') + 0.05, 'the Volvo throws a wider drift than the VAZ: ' + angle('volvo') + ' vs ' + angle('vaz'));
  for (const id of ['sedan', 'vaz', 'skoda', 'mazda', 'volvo', 'dacia']) for (const kmh of [30, 50, 90]) {
    const st = { ...car(), v: kmh / 3.6 }; held(st, { lf: true, up: true }, 1.5, tuneOf(id));
    assert.ok(Math.abs(st.slip) < 1e-9, id + ' at ' + kmh + ' km/h slides on dry ground: ' + st.slip);
  }
});

test('backing slowly, the chase camera eases round to look back over the boot; driving off, it comes behind again', () => {
  const { camera, cam } = camRig(), st = { ...car(), slip: 0 };
  const side = () => (camera.position.x - st.pos.x) * Math.cos(st.h) - (camera.position.z - st.pos.z) * Math.sin(st.h); // + ahead of the car
  cam.reset(st); ride(cam, st, 0.5); assert.ok(side() < -6, 'behind at rest: ' + side());
  st.v = -2; ride(cam, st, 0.3); assert.ok(cam.rear > 0 && cam.rear < 0.6, 'eases round, not a cut: ' + cam.rear);
  ride(cam, st, 2.5); assert.ok(cam.rear > 0.95 && side() > 4, 'over the boot: ' + side());
  assert.ok(camera.look.x < st.pos.x, 'looking the way the car backs');
  st.v = 0; ride(cam, st, 2); assert.ok(cam.rear > 0.95, 'stopped: it stays');
  st.v = 3; ride(cam, st, 2.5); assert.ok(cam.rear < 0.05 && side() < -5, 'driving off: behind again ' + side());
  st.v = -2; ride(cam, st, 3); st.v = -1.5 * REVERSE_LOOK; ride(cam, st, 1); assert.ok(cam.rear > 0.95, 'speeding up a little backing in: it holds');
  st.v = -2.5 * REVERSE_LOOK; ride(cam, st, 2.5); assert.ok(cam.rear < 0.05, 'backing fast: behind again');
  cam.reset(st); st.v = -1.5 * REVERSE_LOOK; ride(cam, st, 2); assert.ok(cam.rear < 1e-9, 'already backing fast: it stays behind');
});

test('the parking sensors find the gap behind the car, and say nothing when it is clear', () => {
  const wall = (x, z, h) => bodyHit(x, z, h, wx => wx < -3.2); // a wall 1 m behind the sedan's rear bumper (-2.18)
  const gap = rearGap(0, 0, 0, wall);
  assert.ok(gap > 0.9 && gap <= 1.2, 'about a metre: ' + gap);
  assert.equal(rearGap(0, 0, Math.PI, wall), Infinity, 'facing it: nothing behind');
  assert.equal(rearGap(1.5, 0, 0, wall), Infinity, 'over 1.8 m away: nothing');
});

test('steerFor: the wheel angle that turns the car as fast as it is seen turning, none below walking pace', () => {
  
  assert.equal(steerFor(0.5, 0.5), null);
  const s = steerFor(0.3, 10); assert.ok(Math.abs(10 * Math.tan(s) / 2.63 - 0.3) < 1e-9, 'step() turns at v·tan(steer)/2.63');
  assert.ok(steerFor(0.3, -10) < 0, 'backing, the wheels point the other way'); assert.equal(steerFor(50, 5), 0.6, 'never past the lock');
});

test('lean: a car turning left at speed rolls, braking dips the nose, and both settle back level', () => {
  const st = { v: 15, roll: 0, pitch: 0 };
  for (let i = 0; i < 60; i++) lean(st, 0.4, -6, 1 / 60);
  assert.ok(st.roll > 0.01 && st.pitch < -0.005, JSON.stringify(st));
  for (let i = 0; i < 240; i++) lean(st, 0, 0, 1 / 60);
  assert.ok(Math.abs(st.roll) < 1e-3 && Math.abs(st.pitch) < 1e-3);
});

test('near the limit the tail steps out a little: more lifting off, less on the power, none straight or in a real slide', () => {
  const tail = (keys, kmh = 50) => { const st = { ...car(), v: kmh / 3.6, slip: 0 }; for (let i = 0; i < 90; i++) step(st, { lf: true, ...keys }, 1 / 60, ROAD, TUNE); return st; };
  const coast = tail({}), power = tail({ up: true }), town = tail({}, 15);
  assert.ok(coast.att > 0.6 * ATT && coast.att < 1.6 * ATT && Math.abs(coast.slip) < 1e-9, 'the body points inside its path, still gripping: ' + coast.att);
  assert.ok(power.att < coast.att * 0.9, 'power settles the tail: ' + power.att + ' vs ' + coast.att);
  assert.ok(town.att < coast.att * 0.5, 'far from the limit, hardly at all: ' + town.att);
  const lift = { ...car(), v: 14, att: 0, aw: 0 }, gas = { ...lift };
  for (let i = 0; i < 60; i++) { attitude(lift, 0.9, 0.6, 0, 1 / 60); attitude(gas, 0.9, -0.6, 0, 1 / 60); }
  assert.ok(lift.att > gas.att * 1.8, 'lifting off steps it out further: ' + lift.att + ' vs ' + gas.att);
  const right = { ...car(), v: 14 }, slid = { ...car(), v: 14 }, straight = { ...car(), v: 14 };
  for (let i = 0; i < 60; i++) { attitude(right, -0.9, 0, 0, 1 / 60); attitude(slid, 0.9, 0, 1, 1 / 60); attitude(straight, 0, 0, 0, 1 / 60); }
  assert.ok(right.att < 0 && Math.abs(slid.att) < 1e-3 && straight.att === 0, 'mirrored the other way; a real slide shows as slip instead');
  const st = { ...coast }; stopCar(st); assert.deepEqual([st.att, st.aw], [0, 0]);
});
