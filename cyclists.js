// Cyclists in the bike lanes and on the cycle paths (pure, tested). cycleNet() joins the painted bike lanes (kerb-parking.js
// bikeLanes, each ridden one way) and the mapped cycleways (both ways, keeping to the driving side) where one runs on
// into another; createCyclists() rides people along them around the player: each at their own pace, slowing behind
// the rider ahead, stopping for the player's car, and across a junction only when its light isn't red or amber.
// cyclist-figures.js draws them.
import { cumLen, pointAt } from './geom.js';
import { ranRed } from './traffic.js';

const JOIN = 8, KEEP = 0.5; // m: how far a lane may end from the next one's start; how far right of a path's middle to ride
export const RIDERS = [0, 0.35, 0.7, 1]; // the share of the most riders, by pedestrians.js PEOPLE level
const piece = g => { const cum = cumLen(g); return { g, cum, len: cum.at(-1), next: [] }; };
const shift = (g, d) => g.map((p, i) => { const a = g[Math.max(0, i - 1)], b = g[Math.min(g.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / l * d, p[1] + (b[0] - a[0]) / l * d]; });

// lanes: bikeLanes(roads); paths: world.js paths ({ g, t, type }); side: the driving side. → pieces { g, cum, len, next }
// (next: the pieces that carry on from its end, not back the way it came)
// The rider on the bike, in bike space (metres, +x forward, y up; cyclist-figures.js draws it): the wheels' radius and
// axles, the crank's axle (BB) and length, the hip over the saddle and the legs' lengths. pedalLeg(phase, s) → { hip, knee,
// ankle, pedal } ([x, y]) for leg s (0 right, 1 left): the pedal half a turn apart, turning the way the wheels roll, the
// ankle just over it and the knee bent forward where thigh and shin meet.
export const RIDE = { wheel: 0.34, rear: -0.52, front: 0.55, bb: [-0.1, 0.29], crank: 0.17, hip: [-0.31, 1.04], thigh: 0.46, shin: 0.47, ankle: 0.07 };
export function pedalLeg(phase, s = 0) {
  const a = -(phase + s * Math.PI), { bb, crank, hip, thigh: t, shin: n } = RIDE;
  const pedal = [bb[0] + crank * Math.cos(a), bb[1] + crank * Math.sin(a)], ankle = [pedal[0] - 0.02, pedal[1] + RIDE.ankle];
  const dx = ankle[0] - hip[0], dy = ankle[1] - hip[1], d = Math.min(Math.hypot(dx, dy), t + n - 1e-3);
  const off = Math.acos(Math.max(-1, Math.min(1, (t * t + d * d - n * n) / (2 * t * d)))), b = Math.atan2(dy, dx) + off; // (turned towards +x: the knee forward)
  return { hip, knee: [hip[0] + t * Math.cos(b), hip[1] + t * Math.sin(b)], ankle, pedal };
}
export function cycleNet(lanes, paths, side = 'right') {
  const k = side === 'left' ? -1 : 1, out = lanes.filter(g => g.length > 1).map(piece);
  for (const p of paths) if (p.type === 'cycleway' || p.t?.highway === 'cycleway' || (/^(path|footway)$/.test(p.t?.highway) && p.t?.bicycle === 'designated')) {
    if (p.g.length > 1) out.push(piece(shift(p.g, KEEP * k)), piece(shift(p.g.slice().reverse(), KEEP * k)));
  }
  const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  for (const a of out) {
    const end = a.g.at(-1), u = unit(a.g.at(-2), end);
    for (const b of out) {
      if (b === a || Math.hypot(b.g[0][0] - end[0], b.g[0][1] - end[1]) > JOIN) continue;
      const w = unit(b.g[0], b.g[1]); if (u[0] * w[0] + u[1] * w[1] > -0.3) a.next.push(b);
    }
  }
  return out.filter(p => p.len > 2);
}

// net: cycleNet(); max: the most riders; seen(x, z): on screen (nobody appears or vanishes there).
// → { riders, crossing, step(dt, player, signals, cars), setLevel(level, x, z), hit(x, z, h), bump(rider, x, z), clear(x, z, r) }
// riders: [{ id, x, z, h, v, phase, look, wait, rider: true }]; crossing: those in a junction, for traffic to mind.
export function createCyclists(net, { rand = Math.random, max = 20, radius = 170, seen = () => false } = {}) {
  const riders = [], crossing = []; let target = 0, ids = 0, spawnT = 0;
  const pose = r => { const [x, z, ux, uz] = pointAt(r.on.g, r.on.cum, r.s); r.x = x; r.z = z; r.h = Math.atan2(-uz, ux); };
  function spawn(px, pz, anywhere) {
    const near = net.filter(p => Math.hypot(p.g[0][0] - px, p.g[0][1] - pz) < radius + p.len / 2), total = near.reduce((t, p) => t + p.len, 0);
    if (!total) return;
    let u = rand() * total, p = near[0]; for (const q of near) if ((u -= q.len) <= 0) { p = q; break; }
    const r = { id: ids++, rider: true, on: p, s: rand() * p.len, v: 0, want: 3.5 + rand() * 3, phase: rand() * 6.28, look: Math.floor(rand() * 1e6), wait: 0, held: 0 };
    pose(r); if ((!anywhere && seen(r.x, r.z)) || Math.hypot(r.x - px, r.z - pz) > radius) return;
    r.v = r.want; riders.push(r);
  }
  function step(dt, player, signals = [], cars = []) {
    const px = player?.x ?? 0, pz = player?.z ?? 0;
    if ((spawnT -= dt) <= 0) { spawnT = 0.3; for (let k = 0; k < 8 && riders.length < target; k++) spawn(px, pz); } // (a few tries: many spots are on screen or past the radius)
    crossing.length = 0;
    for (let i = riders.length - 1; i >= 0; i--) {
      const r = riders[i];
      if (Math.hypot(r.x - px, r.z - pz) > radius + 40 && !seen(r.x, r.z)) { riders.splice(i, 1); continue; }
      if (r.wait > 0) { r.wait -= dt; r.v = 0; if (r.wait <= 0) r.state = null; continue; }
      let room = Infinity;
      if (r.s >= r.on.len - 0.1) { // at the end of a piece: on to the next, over the junction between
        const n = r.on.next; if (!n.length) { r.v = 0; if (!seen(r.x, r.z)) riders.splice(i, 1); continue; }
        const b = r.pick ??= n[Math.floor(rand() * n.length)], a = r.on.g.at(-1);
        if (r.held < 60 && ranRed(signals, a[0], a[1], b.g[0][0], b.g[0][1], st => st !== 'green')) { r.held += dt; r.v = 0; continue; }
        const gap = Math.hypot(b.g[0][0] - a[0], b.g[0][1] - a[1]);
        r.on = gap > 0.5 ? Object.assign(piece([a, ...b.g]), { next: b.next, over: gap }) : b; r.s = 0; r.pick = null; r.held = 0;
      }
      if (r.on.over && r.s < r.on.over) crossing.push({ x: r.x, z: r.z, h: r.h, v: r.v, r: 0.8 });
      const fx = Math.cos(r.h), fz = -Math.sin(r.h);
      const ahead = (o, reach, wide) => { const dx = o.x - r.x, dz = o.z - r.z, along = dx * fx + dz * fz; return along > 0 && along < reach && Math.abs(dz * fx - dx * fz) < wide ? along : Infinity; };
      for (const o of riders) if (o !== r) room = Math.min(room, ahead(o, 6, 0.8) - 2.2);
      if (player) room = Math.min(room, ahead(player, 9, 1.6) - 3.2);
      if (r.on.over && r.s < r.on.over) for (const c of cars) room = Math.min(room, ahead(c, 8, 1.6) - 3.2); // (in a junction: mind the traffic)
      const want = Math.min(r.want, Math.sqrt(2 * 3 * Math.max(0, room)));
      r.v = want > r.v ? Math.min(want, r.v + 1.5 * dt) : want;
      r.s = Math.min(r.on.len, r.s + r.v * dt); r.phase += r.v * dt / 5 * Math.PI * 2; // (a turn of the pedals every 5 m)
      pose(r);
    }
  }
  function hit(x, z, h) { // who a car (4.4 × 1.8 m) at (x, z) facing h would touch (a bike is about 1.8 m long)
    const cs = Math.cos(h), sn = Math.sin(h);
    for (const r of riders) { const dx = r.x - x, dz = r.z - z; if (dx * dx + dz * dz < 16 && Math.abs(dx * cs - dz * sn) < 3.1 && Math.abs(dx * sn + dz * cs) < 1.3) return r; }
    return null;
  }
  const bump = r => { r.wait = 2.5; r.v = 0; r.state = 'stagger'; }; // knocked: stops and gathers themself
  const clear = (x, z, d) => { for (let i = riders.length - 1; i >= 0; i--) if (Math.hypot(riders[i].x - x, riders[i].z - z) < d) riders.splice(i, 1); };
  const setLevel = (level, x, z) => { // (the first riders start anywhere, as nothing is on screen yet)
    target = Math.round(max * (RIDERS[level] ?? 0)); while (riders.length > target) riders.pop();
    if (!riders.length && x != null) for (let k = 0; k < target * 8 && riders.length < target; k++) spawn(x, z, true);
  };
  return { riders, crossing, step, setLevel, hit, bump, clear };
}
