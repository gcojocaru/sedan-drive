// Driving shared by both drive pages: controls, the physics step, posing the car, the chase camera and the speed HUD.
import { groundPose, roadGrade } from './car-ground.js';
import { gearbox, engineDrag } from './gearbox.js';

// held keys (by KeyboardEvent.code) → controls; pad (gamepad.js poll(), optional) adds analogue steer (left 1 … right -1),
// thr and brk (0–1), which held keys override at full; touch (touch.js's steer(), optional) is the touch steering zone's
// analogue steer, undefined with no finger on it, which a held steering key overrides and which overrides the pad's
export function readKeys(k, pad, touch) {
  const c = { up: k.KeyW || k.ArrowUp, dn: k.KeyS || k.ArrowDown, lf: k.KeyA || k.ArrowLeft, rt: k.KeyD || k.ArrowRight, hb: k.Space };
  if (touch !== undefined && !c.lf && !c.rt) c.steer = touch;
  if (!pad) return c;
  return { up: c.up || pad.thr > 0, dn: c.dn || pad.brk > 0, lf: c.lf, rt: c.rt, hb: c.hb || pad.hb,
    steer: c.lf || c.rt ? undefined : c.steer ?? pad.steer, thr: c.up ? 1 : pad.thr, brk: c.dn ? 1 : pad.brk };
}

// Headlight beams for both drive pages. They fall off as 1/d (decay 1), not the real 1/d²: a real eye or camera
// copes with the pool right in front of the car, but here it made a tree or wall a few metres ahead brighter than a
// lamp bulb, and the bloom spread it into a white haze. The strengths light the road at 15 m (low) and 25 m (high)
// as brightly as the old 1/d² beams (260 and 900) did.
export const BEAMS = { low: 17, high: 36, decay: 1 };
export function setBeams(C, low, high) {
  for (const [lights, on, power] of [[C.lights.low, low, BEAMS.low], [C.lights.high, high, BEAMS.high]])
    for (const l of lights) { l.decay = BEAMS.decay; l.intensity = on ? power : 0; l.visible = on; }
}

// Set up a buildCar()-shaped car for driving: lamps off, shadows only from the body, wheels found by name.
export function rigCar(C) {
  const car = C.car; car.rotation.order = 'YXZ';
  C.lights.low.concat(C.lights.high, C.lights.fog, C.extraLights).forEach(l => { l.visible = false; l.intensity = 0; });
  car.traverse(o => { if (o.isMesh) { o.castShadow = o.material !== C.glass && o.material !== C.lensClear && !C.glasses?.includes(o.material); o.receiveShadow = false; } });
  C.IN.traverse(o => { if (o.isMesh) o.castShadow = false; });
  car.getObjectByName('underbody')?.traverse(o => { if (o.isMesh) o.castShadow = false; });
  const wheels = ['front_R', 'front_L', 'rear_R', 'rear_L'].map(k => { const w = car.getObjectByName('wheel_' + k); return w && { w, front: k.startsWith('front'), side: k.endsWith('R') ? 1 : -1, base: w.rotation.y }; }).filter(Boolean);
  return { C, car, wheels, swFace: car.getObjectByName('steering_wheel_face') };
}

// One physics step of st = { pos, h, v, steer, spin, roll, pitch, slip } (m, rad, m/s; heading 0 = +x; slip: the angle
// from the heading to the way the car is actually moving, 0 unless it slides; rw, pw: the body's roll and pitch rates).
// k: controls from readKeys (steer, thr and brk, when there, set the steering lock and scale the engine and brakes).
// The automatic gearbox (gearbox.js) keeps st.gear, st.rpm, st.load: the drive dips while it shifts and follows the
// engine's torque, and with the throttle shut the engine brakes, harder in the low gears. The brakes build up while
// held (st.brake, 0.35 to full in a quarter of a second), so a tap slows the car gently; full is 13 m/s² on dry ground.
// Braked to a stop, the brake holds the car there (st.hold): it backs up once the brake is let go and pressed again, or
// held on for half a second, so waiting at a light doesn't roll it back into the car behind.
// surf: the ground under the car, { vmax, drag, rough, grip, air }. tune: the page's car, { power, idle, vtop, brake, grip, steer, roll } (brake: how much harder than stock the brakes bite, default 1; the engine pulls to the lower of the surface's vmax and the car's vtop; grip scales the tyres' sideways DRY, steer the lock at a crawl and how fast the steering turns in, roll how far the body leans in a corner, each 1 for the stock car). air is the aero drag per m/s of speed squared (0.0011 unless the surface says: a smooth road offers less, so a fast car can reach its rated top).
// grip (default 1, dry) is the share of dry tyre grip left on wet or snowy ground: brakes and handbrake bite by that share,
// and the engine can't pull harder than 10 * grip m/s². Tyres have one budget to share: cornering eats into the power you
// can put down, and braking eats into the sideways grip as the body's weight moves forward.
// Sideways the tyres hold the car's path to DRY * grip m/s²; the steering lock is kept just inside that (LOCK), so held keys never
// slide on dry ground, but the handbrake (rear wheels locked: a third of the grip), hard braking and too much speed on wet
// or snowy ground do: the body then runs ahead of its path, scrubbing speed. The rear tyres pull it back the harder the
// further out it is (DRIFT; less with the power on), so a drift's angle follows throttle and steering (0.85 rad at most).
// The handbrake slows by 5 m/s² × grip: a flick breaks the rear loose without stopping the car. Lift off or brake mid-corner
// and the car rotates a little more, as the rear unloads; hold the power on and it understeers. Let go of the steering in a
// slide and the car counter-steers and catches it.
// collide(nx, nz, nh), if given, sees each move first: falsy lets it, 'stop' refuses it, anything else is a solid the car
// may glance off: it slides along with the speed along it, turning towards it. The result says { blocked } when the move
// was refused, and impact: the speed into the obstacle (m/s; the whole speed when blocked, a share of it when glancing).
// A hit kicks the body's springs: head-on the nose (or, backing, the tail) dips into it; a glance rocks it sideways.
export const DRY = 15;
export const LOCK = 0.9; // the share of the tyres' sideways grip held keys ask for on dry ground
export const DRIFT = 0.9; // rad/s: how hard the rear tyres pull a slide back at 0.6 rad (more further out)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function step(st, k, dt, surf, tune, collide) {
  const g = clamp(surf.grip ?? 1, 0.05, 1), slip = st.slip || 0, sliding = Math.abs(slip) > 0.15;
  const v = Math.abs(st.v), hb = k.hb && v > 4, back = Math.sign(st.v || 1);
  const D = DRY * (tune.grip ?? 1), S = tune.steer ?? 1, R = tune.roll ?? 1; // the car's own tyres, steering and springs
  const slide = clamp((Math.abs(slip) - 0.1) / 0.3, 0, 1); // how far into a slide (0 gripping, 1 from 0.4 rad): what changes in one changes smoothly
  // the steering's reach: held keys ask LOCK (90%) of dry grip, or a little past a soaked or loose road's (0.9·grip^0.35 of dry),
  // so a held corner there eases into a slide; steering against a slide reaches further as it grows, so it can be caught
  const geo = steerGeo(v, S), lock = Math.min(geo, Math.atan(LOCK * D * g ** 0.35 * 2.63 / Math.max(1, v * v)));
  const catchLock = Math.min(geo, lock + 1.5 * Math.abs(slip));
  // keys and touch steer by steps, so the lock eases in while a key is held (st.steerT, s, signed): a tap is a nudge, and
  // the whole lock comes after 0.1 s at a crawl, 0.4 s from about 55 km/h; steering against a slide is at once
  const dir = (k.lf ? 1 : 0) - (k.rt ? 1 : 0), against = dir && dir === Math.sign(slip) * back;
  st.steerT = !dir || k.steer !== undefined ? 0 : Math.sign(st.steerT || 0) === dir ? st.steerT + dir * dt : dir * dt;
  let target = k.steer ?? dir * ((sliding && against) || hb ? 1 : Math.min(1, (Math.abs(st.steerT) * S / (0.1 + 0.3 * clamp((v - 3) / 12, 0, 1))) ** 1.6));
  if (!dir && Math.abs(target) < 0.1 && sliding) target = clamp(1.6 * slip / catchLock, -1, 1) * back; // counter-steer (a pad's centred stick or the touch zone's middle too)
  const reach = target && Math.sign(target) === Math.sign(slip) * back ? catchLock : lock + (geo - lock) * (hb ? 1 : k.up ? clamp((Math.abs(slip) - 0.3) / 0.2, 0, 1) : 0); // (the handbrake, or power in a drift, turns it in)
  const sp = clamp((v - 8) / 32, 0, 1) ** 2 * (3 - 2 * clamp((v - 8) / 32, 0, 1));
  st.steer += (target * reach - st.steer) * Math.min(1, dt * (target ? (9.5 - 3.5 * sp) * S : 12));
  const corner = v * st.v * Math.tan(st.steer) / 2.63 * (hb ? 1.5 : 1), latWant = Math.abs(corner);
  const gear0 = st.gear, box = gearbox(st, k.up && st.v > -0.2 ? k.thr ?? 1 : 0, dt); // the share of the drive reaching the wheels
  if (st.gear > gear0 && gear0 > 0) st.pw = (st.pw || 0) - 0.1; // an upshift nods the nose
  // braked to a stop, the brake holds the car there: it backs up once the brake is pressed again, or held for half a second
  const holding = k.dn && !k.up && st.v <= 0.2 && st.hold > 0;
  st.hold = !k.dn ? 0 : st.v > 0.2 ? 0.5 : Math.max(0, (st.hold || 0) - dt);
  st.brake = k.dn && st.v > 0.2 ? Math.min(1, (st.brake || 0.3) + 2.8 * dt) : 0;
  let engine = 0, brake = 0;
  if (k.up) engine = (st.v < -0.2 ? 18 * g : Math.min(tune.power * Math.max(0, 1 - Math.max(0, st.v) / Math.min(surf.vmax, tune.vtop ?? Infinity)) + tune.idle, 10 * g) * box) * (k.thr ?? 1);
  if (k.dn && !holding) brake = (st.v > 0.2 ? -13 * g * (tune.brake ?? 1) * st.brake : -Math.min(5, 10 * g)) * (k.brk ?? 1);
  if (!hb) engine = Math.min(engine, Math.sqrt(Math.max(0, (D * g) ** 2 - latWant ** 2)) + slide * engine); // power and cornering share the tyres (in a slide the power gets through)
  const dragBrake = !k.up && st.v > 1 ? engineDrag(st) : 0;
  const long = Math.abs(brake) + (k.hb ? 5 * g : 0); // weight forward under the brakes, and the handbrake locking the back
  const hold = D * g * (hb ? 0.3 : 1) * Math.min(1, Math.sqrt(Math.max((0.3 * D * g) ** 2, (1.1 * D * g) ** 2 - long ** 2)) / (D * g)) * (k.up ? 1 - 0.25 * slide * (k.thr ?? 1) : 1);
  let a = engine + brake - dragBrake - (surf.air ?? 0.0011) * st.v * Math.abs(st.v) - surf.drag * st.v - Math.sign(st.v) * 0.3;
  if (surf.height) {
    const grade = roadGrade(surf.height, st.pos.x, st.pos.z, st.h + slip);
    a -= 9.81 * grade / Math.hypot(1, grade);
  }
  if (k.hb) a -= Math.sign(st.v) * 5 * g; // (enough to break the rear loose, not to stop the car: a flick starts a drift)
  if (slip) a -= Math.sign(st.v) * Math.min(hold, 12) * Math.abs(Math.sin(slip)) * (k.up ? 0.5 : 1); // sliding sideways scrubs speed
  st.v += a * dt;
  if (!k.up && !k.dn && Math.abs(st.v) < 0.4) st.v = 0;
  st.v = holding ? 0 : clamp(st.v, -9, tune.vtop);
  // lift off or brake and the rear unloads: the body turns in a little more; power on the front washes it out
  const wt = clamp((Math.abs(brake) + dragBrake - (hb ? 0 : engine)) / D, -1, 1); // the weight moving forward (+) or back (−)
  const yaw = st.v * Math.tan(st.steer) / 2.63 * (hb ? 1.5 : 1) * (1 + (wt > 0 ? 0.2 : 0.12) * wt);
  // the path follows the body only as fast as the tyres hold it
  const most = hold / Math.max(0.5, v) * dt;
  const path = st.h + slip + clamp(yaw * dt - slip, -most, most), turn = (path - st.h - slip) / dt;
  // the body runs ahead of its path, but the rear tyres pull it back the harder the further it is out (soft, from about
  // 0.5 rad, past 0.6 strongly; power pushes the rear out and holds it wider), so a drift's angle follows the throttle and
  // the steering instead of sitting at a stop; 0.85 rad is the hard end
  const out = st.h + yaw * dt - path, was = Math.abs(slip), back2 = DRIFT * (1 - 0.45 * (k.up ? k.thr ?? 1 : 0)) * (was / 0.6) ** 3 * dt;
  const nh = path + clamp(out - Math.sign(out) * Math.min(Math.abs(out), back2), -0.85, 0.85);
  const res = { braking: (k.dn && st.v > 0.2) || holding || k.hb, reversing: st.v < -0.2, blocked: false, impact: 0 };
  const move = (p, h, speed) => { const x = st.pos.x + Math.cos(p) * speed * dt, z = st.pos.z - Math.sin(p) * speed * dt; return [x, z, h]; };
  const [nx, nz] = move(path, nh, st.v), hit = collide?.(nx, nz, nh);
  if (!hit) { st.h = nh; st.pos.x = nx; st.pos.z = nz; st.slip = path - nh; }
  else {
    let glanced = false;
    if (hit !== 'stop' && v > 1) for (const d of [0.15, 0.3, 0.5]) { // glance: slide along it, losing the speed into it
      for (const sg of [1, -1]) {
        const p = path + sg * d, h = st.h + sg * d * 0.5, speed = st.v * Math.cos(d), [x, z] = move(p, h, speed);
        if (!collide(x, z, h)) { st.h = h; st.pos.x = x; st.pos.z = z; st.slip = 0; st.v = speed - Math.sign(speed) * Math.min(Math.abs(speed), 6 * dt); res.impact = v * Math.sin(d); st.rw = (st.rw || 0) + sg * res.impact * 0.05; glanced = true; break; } // (the body rocks off it)
      }
      if (glanced) break;
    }
    if (!glanced) { res.blocked = true; res.impact = v; st.pw = (st.pw || 0) - Math.sign(st.v) * Math.min(v, 20) * 0.05; } // the nose (or tail) dips into it
  }
  // the body on springs: it leans into turns and pitches under braking and acceleration, overshoots a little and settles
  lean(st, turn, a, dt, R);
  attitude(st, st.v * turn / (D * g), wt, slide, dt);
  if (surf.rough && v > 3) st.pw += (Math.random() - 0.5) * 0.25;
  st.spin += st.v * dt / 0.308;
  return res;
}

// The tyres' own slip angle: near the limit the body points a little inside its path (the tail steps out), more as the
// weight comes off the rear (shift > 0: lifting off, braking), less with the power on; it fades as a real slide takes
// over, which shows as st.slip. use: the sideways acceleration as a share of the grip (signed). Only the body drawn turns
// (st.att, its rate st.aw; syncCar adds it to the heading): the path and collisions stay with st.h.
export const ATT = 0.06; // rad: the body's angle to its path at the limit, at a neutral throttle
export function attitude(st, use, shift, slide, dt) {
  const u = clamp(use, -1.2, 1.2), to = ATT * u * (0.35 + 0.65 * u * u) * (1 + 0.6 * shift) * (1 - slide) * (st.v < 0 ? 0.3 : 1);
  st.aw = (st.aw || 0) + (64 * (to - (st.att || 0)) - 8 * (st.aw || 0)) * dt; st.att = clamp((st.att || 0) + st.aw * dt, -0.12, 0.12);
}
// the geometric steering lock at v m/s (S: the car's steer factor), before the tyres' grip caps it
export const steerGeo = (v, S = 1) => 0.66 * S / (1 + v / 18);
// Stop the car dead where it stands (a reset): no speed, steering, slide or brake hold, and the gearbox back in first.
// The body on its springs, from how fast the car turns (rad/s) and gains speed (m/s²): roll and pitch with their rates
// (st.rw, st.pw). R: the car's roll softness. Also poses other players' cars (player-cars.js) from their motion.
export function lean(st, turn, a, dt, R = 1) {
  const rollTo = clamp(st.v * turn * 0.0055 * R, -0.07 * R, 0.07 * R), pitchTo = clamp(a * 0.0024, -0.055, 0.036);
  st.rw = (st.rw || 0) + (30 * (rollTo - st.roll) - 4 * (st.rw || 0)) * dt; st.roll = clamp(st.roll + st.rw * dt, -0.09 * Math.max(1, R), 0.09 * Math.max(1, R));
  st.pw = (st.pw || 0) + (49 * (pitchTo - st.pitch) - 5.6 * (st.pw || 0)) * dt; st.pitch = clamp(st.pitch + st.pw * dt, -0.07, 0.05);
}
// The front wheels' angle that turns a car at `turn` rad/s at v m/s (the 2.63 m wheelbase step() steers by), or null
// below walking pace, where turning says nothing about the wheels.
export const steerFor = (turn, v) => Math.abs(v) < 1 ? null : clamp(Math.atan(turn * 2.63 / v), -0.6, 0.6);
export function stopCar(st) { Object.assign(st, { v: 0, steer: 0, steerT: 0, slip: 0, att: 0, aw: 0, shove: 0, gear: 0, shift: 0, brake: 0, hold: 0, pedal: 0, acc: 0, vWas: 0 }); }

// The car's outline for collisions (m, in its own frame, +x forward): the bumpers' corners and the middle of each side.
export const BODY = [[2.2, 0.86], [2.2, -0.86], [0, 0.88], [0, -0.88], [-2.18, 0.86], [-2.18, -0.86]];
// The first truthy hit(wx, wz) at a point of the outline of a car at (x, z) heading h, else null. A car model with its
// own outline (a longer or wider one from Sketchfab) passes it as `body`; the sedan's BODY is the default.
export function bodyHit(x, z, h, hit, body = BODY) {
  const c = Math.cos(h), s = Math.sin(h);
  for (const [lx, lz] of body) { const r = hit(x + lx * c + lz * s, z - lx * s + lz * c); if (r) return r; }
  return null;
}
// Whether a car at (x, z) heading h can drive off: solid(x, z, h) is false where it stands and every 2 m for `ahead` m.
export function roomAhead(x, z, h, solid, ahead = 8) {
  for (let a = 0; a <= ahead; a += 2) if (solid(x + Math.cos(h) * a, z - Math.sin(h) * a, h)) return false;
  return true;
}
// Parking sensors: how far the car could back straight up from (x, z) heading h before solid(x, z, h) says its body
// hits something, probed every `step` m up to `reach` (Infinity: nothing that close).
export const SENSE = 1.8;
export function rearGap(x, z, h, solid, reach = SENSE, step = 0.15) {
  for (let d = 0; d <= reach + 1e-9; d += step) if (solid(x - Math.cos(h) * d, z + Math.sin(h) * d, h)) return d;
  return Infinity;
}

// Paint a buildCar()-shaped car (its `paint` material, or every material in `paints`) in colour `hex`, or back in its
// own colours with null. A model from Sketchfab may paint its body in more than one material (a two-tone car), so all
// of them change together and each keeps its own colour and texture for Factory. Pale paints reflect less of the sky
// and have a weaker clearcoat, so a white car doesn't wear the sun as a big bright patch.
export function repaint(C, hex) {
  const list = C.paints ?? (C.paint ? [C.paint] : []); if (!list.length) return;
  const n = parseInt(String(hex ?? '').replace('#', ''), 16), lum = Number.isFinite(n)
    ? (0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255)) / 255 : 0;
  const pale = !!hex && lum > 0.65; // (white and silver show the sun's reflection as a huge patch)
  C.factoryPaints ||= new Map();
  for (const m of list) {
    if (!C.factoryPaints.has(m)) C.factoryPaints.set(m, { color: m.color.clone(), map: m.map, env: m.envMapIntensity, coat: m.clearcoat });
    const own = C.factoryPaints.get(m);
    if (hex) { m.color.set(hex); m.map = null; } else { m.color.copy(own.color); m.map = own.map; } // (the VAZ's own paint is a texture)
    if (own.env !== undefined) m.envMapIntensity = own.env * (pale ? 0.55 : 1);
    if (own.coat !== undefined) m.clearcoat = own.coat * (pale ? 0.65 : 1);
    m.needsUpdate = true;
  }
}

// How brightly each lamp glows (emissive intensity). ACES turns a bright red salmon past ~1.5 and peach past 5, so the
// tail lamps stay at 0.9 (red) and the brakes at 4 (a hot core); the bloom takes luminance, which red has little of, so
// red lamps never bloom and their halos come from car-lamps.js. The daytime running lights are on while the car runs.
export const LAMPS = { head: 6, drl: 4, tail: 0.9, brake: 4, reverse: 5 };

// Pose the car, its wheels and steering wheel, and light its lamps: head (head: the headlights are on), running, tail,
// brake and reverse.
export function syncCar({ C, car, wheels, swFace }, st, s, head, height) {
  const ground = height && groundPose(height, st.pos.x, st.pos.z, st.h);
  car.position.set(st.pos.x, ground?.y ?? 0, st.pos.z);
  car.rotation.set(st.roll + (ground?.roll ?? 0), st.h + (st.att || 0), st.pitch + (ground?.pitch ?? 0));
  const rate = 0.308 / (C.wheelRadius || 0.308); // (a car with bigger wheels turns them slower for the same speed)
  for (const w of wheels) w.w.rotation.set(0, w.base + (w.front ? st.steer : 0), (C.wheelSpin ?? (w.side > 0 ? -1 : 1)) * st.spin * rate);
  if (swFace) swFace.rotation.z = st.steer * 4;
  const L = LAMPS; C.headMat.emissiveIntensity = head ? L.head : 0; if (C.drlMat) C.drlMat.emissiveIntensity = L.drl;
  C.cbrakeMat.emissiveIntensity = s.braking ? L.brake : 0; // (before the tails: a downloaded car's centre brake light is its tail lamp)
  C.tailMat.emissiveIntensity = s.braking ? L.brake : head ? L.tail : 0;
  C.revMat.emissiveIntensity = s.reversing ? L.reverse : 0;
  if (C.brakeRevMat) { // (a lens the exporter named reverse but that is also a brake light: brake wins, then reverse)
    C.brakeRevMat.emissive.set(s.reversing && !s.braking ? 0xffffff : 0xff2010);
    C.brakeRevMat.emissiveIntensity = s.braking ? L.brake : s.reversing ? L.reverse : head ? L.tail : 0;
  }
}

// Where the camera is t s into the slow orbit round the car before the drive starts (once in 40 s, swinging between 7
// and 11 m out and 1.6 and 4.5 m up, above the ground on hills too): { pos: [x, y, z], look: [x, y, z] }.
export function orbitPose(st, t, height = () => 0) {
  const a = st.h + Math.PI + t * 2 * Math.PI / 40, r = 9 + 2 * Math.sin(t * 0.37), y = 3.05 + 1.45 * Math.sin(t * 0.23);
  const x = st.pos.x + Math.cos(a) * r, z = st.pos.z - Math.sin(a) * r, g = height(st.pos.x, st.pos.z);
  return { pos: [x, y + Math.max(height(x, z), g), z], look: [st.pos.x, g + 0.9, st.pos.z] };
}

// Chase camera (mode 0) that rides behind the car, or the driver's view (mode 1). The chase camera sits in the car's
// frame at a yaw that eases towards the way the car travels (most of a slide's angle shows); only the yaw lags, so its
// distance holds at any speed. Faster, it sits a little closer and lower, looks further ahead and widens its view.
// occluded(x, z, y), if given, says whether a point of the sightline is inside something: the camera pulls in fast in
// front of the nearest one (never staying behind it) and eases back out slowly. At speed it trembles a little, as a camera
// bolted to a fast car would (a few centimetres, from about 30 km/h). It drops back a little under power and closes in
// under the brakes (st.acc, from the gearbox), and kick(speed) throws it on towards the car in a crash, the view nodding
// down, on a spring that overshoots once and settles.
// Modes past those two, through CAMERAS: the bumper (low on the nose, looking down the road) and a cinematic camera that
// stands by the road ahead and turns to follow the car past it, then moves on ahead once the car is 45 m off or out of
// its sight for a moment (trackside).
export const CAMERAS = ['Chase', 'Driver', 'Bumper', 'Cinematic'];
// C cycles the cameras, but a model without a usable cabin (the Mazda) skips the driver's seat.
export const nextCamera = (mode, inside = true) => { do { mode = (mode + 1) % CAMERAS.length; } while (!inside && mode === 1); return mode; };
export const REVERSE_LOOK = 15 / 3.6; // m/s: backing slower than this, the chase camera looks back over the boot
// The cameras' fields of view (vertical, degrees) were set on a 16:10 window. On any other screen the longer side sees
// what a 16:10 window's width sees: a phone held upright sees about 44° across instead of 29°, and a 19.5:9 phone on its
// side no longer stretches to 100–115° at its edges.
export const FOV_ASPECT = 1.6;
export const fovFor = (fov, aspect) => Math.atan(Math.tan(fov * Math.PI / 360) * FOV_ASPECT / Math.max(aspect || FOV_ASPECT, 1)) * 360 / Math.PI;
export const FOLLOW = 10; // rad/s: how stiffly the chase camera's yaw follows the car (a critically damped spring)
export const LEAN = 0.004; // rad per m/s² sideways: the chase camera leans into a corner (about 2° at 10 m/s²)
export function chaseCamera(camera, car, height = () => 0) {
  const look = camera.position.clone(), REST = 7.8; let yaw = 0, yawV = 0, path = null, lat = 0, dist = REST, clock = 0, spot = null, hidden = 0, surge = 0, jolt = 0, joltV = 0, rear = 0;
  const still = st => { yaw = st.h; yawV = lat = 0; path = null; dist = REST; }; // (a cut: nothing carried over)
  return {
    reset(st) { still(st); surge = jolt = joltV = rear = 0; },
    get rear() { return rear; }, // 0 behind the car … 1 looking back over its boot (reversing slowly)
    // a crash at `speed` m/s: the camera is thrown on towards the car (and the view nods down), then springs back
    kick(speed) { joltV += Math.min(speed, 25) * 0.18; },
    // before the drive starts: the orbit round the car (orbitPose), or a given pose instead (the intro flight, flyover.js)
    orbit(st, t, pose = orbitPose(st, t, height)) {
      camera.position.set(...pose.pos); camera.lookAt(...pose.look);
      camera.fov = fovFor(50, camera.aspect); camera.near = 0.1; camera.updateProjectionMatrix(); still(st);
    },
    // bumps: how rough the road under the car is, 0 smooth asphalt … 1 off the road (road-surfaces.js rumble: gravel 0.72, cobbles 0.95)
    update(st, mode, dt, occluded, glance, bumps = 0) {
      const pan = glance?.yaw ?? 0, tilt = glance?.pitch ?? 0;
      const t = Math.min(1, Math.max(0, (st.v - 8) / 37)), sp = t * t * (3 - 2 * t); // 0 up to 8 m/s, 1 from 45 m/s
      if (mode !== 3) spot = null;
      joltV += (-220 * jolt - 10 * joltV) * dt; jolt += joltV * dt; // (a spring that overshoots once)
      if (mode === 0) {
        // backing slowly (to park), the camera eases round to the nose and looks back over the boot, a little higher;
        // stopped, or backing a little faster (up to twice that), it stays where it is; driving off or backing fast, it
        // comes round behind again
        if (st.v < -0.3 && st.v > -REVERSE_LOOK) rear += (1 - rear) * (1 - Math.exp(-2 * dt));
        else if (st.v > 0.3 || st.v < -2 * REVERSE_LOOK) rear -= rear * (1 - Math.exp(-3 * dt));
        const want = (REST - sp - 1.6 * rear) * Math.cos(tilt), high = Math.max(0.7, 2.9 - 0.45 * sp + (REST - sp) * Math.sin(tilt));
        const ahead = (5 + 4 * sp) * Math.max(0, Math.cos(pan));
        // the yaw follows on a critically damped spring, stepped exactly (the same at any frame rate): it gathers pace
        // into a turn instead of setting off at full speed, and trails a steady corner by as much as before
        const aim = st.h + 0.75 * (st.slip || 0) + Math.PI * rear; let off = yaw - aim; off -= Math.round(off / (2 * Math.PI)) * 2 * Math.PI;
        const e = Math.exp(-FOLLOW * dt), push = (yawV + FOLLOW * off) * dt;
        yawV = (yawV - FOLLOW * push) * e; yaw = aim + (off + push) * e;
        // how hard the car is cornering (its speed times how fast its path turns), smoothed over about a tenth of a second
        const way = st.h + (st.slip || 0); let swing = path === null ? 0 : way - path; swing -= Math.round(swing / (2 * Math.PI)) * 2 * Math.PI; path = way;
        if (dt > 0) lat += (clamp(st.v * swing / dt, -15, 15) - lat) * (1 - Math.exp(-8 * dt));
        const fx = Math.cos(yaw + pan), fz = -Math.sin(yaw + pan);
        let free = Infinity; // along the boom, from 2 m out, with the sightline sloping from the roof up to the camera
        if (occluded) for (let b = 2; ; b = Math.min(want, b + 0.5)) { if (occluded(st.pos.x - fx * b, st.pos.z - fz * b, 1.3 + (high - 1.3) * b / want)) { free = b; break; } if (b >= want) break; }
        const target = free < Infinity ? Math.max(2.5, free - 0.8) : want;
        dist += (target - dist) * (1 - Math.exp(-(target < dist ? 25 : 2.5) * dt));
        if (free < Infinity) dist = Math.min(dist, Math.max(2.5, free - 0.6)); // (the boom is sampled every 0.5 m)
        // it drops back under power and closes in under the brakes (only in, when something stands behind it)
        surge += (clamp((st.acc || 0) * 0.04, -0.35, 0.3) - surge) * (1 - Math.exp(-4 * dt));
        const d = dist + (free < Infinity ? Math.min(0, surge) : surge) - jolt;
        camera.position.set(st.pos.x - fx * d, Math.max(0.7, Math.min(high, 2.2 + 0.12 * dist + dist * Math.sin(tilt))) + 1.3 * rear - 0.35 * jolt, st.pos.z - fz * d);
        clock += dt; const buzz = 0.04 * sp; // (sines at unrelated rates, so the tremble never repeats visibly)
        camera.position.x += buzz * 0.6 * Math.sin(clock * 13.7) * fz; camera.position.z -= buzz * 0.6 * Math.sin(clock * 13.7) * fx;
        // a rough road shakes it from walking pace, faster and harder than the speed tremble (sines at unrelated rates again)
        const shake = clamp(bumps, 0, 1) * clamp(Math.abs(st.v) / 6, 0, 1) * (0.012 + 0.025 * sp);
        camera.position.y += height(camera.position.x, camera.position.z) + buzz * (Math.sin(clock * 17.3) + 0.6 * Math.sin(clock * 29.1 + 1))
          + shake * (Math.sin(clock * 43.1) + 0.7 * Math.sin(clock * 71.7 + 2) + 0.4 * Math.sin(clock * 113.3 + 4));
        camera.lookAt(st.pos.x + fx * ahead, height(st.pos.x + fx * ahead, st.pos.z + fz * ahead) + 1 - 0.8 * rear, st.pos.z + fz * ahead);
        // leaning into the corner, as the view faces along the car (looking back it leans the other way, sideways not at all)
        camera.rotateZ(clamp(LEAN * lat, -0.05, 0.05) * Math.cos(yaw + pan - st.h));
        if (shake) camera.rotateX(0.25 * shake * Math.sin(clock * 57.9 + 1)); // (and nods it a little)
        camera.fov = fovFor(58 + 14 * sp, camera.aspect); camera.near = 0.1;
      } else if (mode === 3) {
        still(st);
        const cx = st.pos.x, cz = st.pos.z, cy = height(cx, cz) + 0.9;
        if (spot && occluded) { // is the car out of its sight? (half and three quarters of the way to it)
          const seen = [0.5, 0.75].every(f => !occluded(spot.x + (cx - spot.x) * f, spot.z + (cz - spot.z) * f, spot.y + (cy - spot.y) * f));
          hidden = seen ? 0 : hidden + dt;
        }
        if (!spot || hidden > 0.4 || Math.hypot(spot.x - cx, spot.z - cz) > 45) { spot = trackside(st, height, occluded); hidden = 0; }
        camera.position.set(spot.x, spot.y, spot.z); camera.lookAt(cx, cy, cz);
        camera.fov = fovFor(38, camera.aspect); camera.near = 0.1;
      } else {
        still(st); // back to the chase view from behind the car
        car.updateMatrixWorld(true);
        const bumper = mode === 2;
        const x = bumper ? 2.3 : -0.18, y = bumper ? 0.62 : 1.2, z = bumper ? 0 : -0.37;
        camera.position.copy(car.localToWorld(look.set(x, y, z)));
        const horizontal = bumper ? 19.7 : 20.18, drop = bumper ? 0.07 : 0.45;
        const reach = horizontal * Math.cos(tilt) + drop * Math.sin(tilt);
        const rise = horizontal * Math.sin(tilt) - drop * Math.cos(tilt);
        const headTurn = clamp(pan, bumper ? -Math.PI / 2 : -2.4, bumper ? Math.PI / 2 : 2.4);
        camera.lookAt(car.localToWorld(look.set(x + reach * Math.cos(headTurn), y + rise, z - reach * Math.sin(headTurn))));
        camera.fov = fovFor(bumper ? 66 + 10 * sp : 68, camera.aspect); camera.near = bumper ? 0.05 : 0.02;
      }
      if (jolt) camera.rotateX(-0.12 * jolt);
      camera.updateProjectionMatrix();
    }
  };
}

// Where the cinematic camera stands: by the road 30 m ahead of the car (18 m, then 10 m if that's inside something),
// to one side or the other, a person's height up; behind the car when it's reversing.
function trackside(st, height, occluded = () => false) {
  const dir = st.v < -0.5 ? -1 : 1, fx = Math.cos(st.h) * dir, fz = -Math.sin(st.h) * dir;
  for (const [a, s] of [[30, 5], [30, -5], [18, 4], [18, -4], [10, 3], [10, -3]]) {
    const x = st.pos.x + fx * a + fz * s, z = st.pos.z + fz * a - fx * s, y = height(x, z) + 1.4;
    if (!occluded(x, z, y)) return { x, y, z };
  }
  const x = st.pos.x - fx * 8, z = st.pos.z - fz * 8;
  return { x, y: height(x, z) + 2.5, z };
}

export const kmhOf = st => Math.round(Math.abs(st.v) * 3.6);
export const gearOf = (st, s) => s.reversing && st.v < 0 ? 'R' : st.v === 0 ? 'N' : st.gear > 0 ? 'D' + st.gear : 'D';
export function speedHud(kmh, gear, st, s) {
  kmh.textContent = kmhOf(st);
  gear.textContent = gearOf(st, s);
}
