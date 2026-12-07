// Trams and trains that run on the mapped rails (pure, tested). The rail ways are joined into long lines, and each line
// runs a timetable: a vehicle sets off from one end every `every` seconds and runs through at its speed, so where every
// car is follows from the clock alone. Traffic and pedestrians get the cars as bodies to keep clear of (railBodies), the
// player's car is stopped by them (railHit, nearer). rail-cars.js draws them.
import { cumLen, pointAt } from './geom.js';

// cars: per vehicle; len, gap: m per car and between cars; width, height: m; v: m/s; every: s between departures
export const KINDS = {
  tram: { cars: 3, len: 10.4, gap: 0.3, width: 2.4, height: 3.4, v: 8.5, every: 140 },
  train: { cars: 6, len: 20, gap: 0.8, width: 2.9, height: 4, v: 22, every: 240 }
};
export const kindOf = t => t?.railway === 'tram' || t?.railway === 'light_rail' ? 'tram' : /^(rail|narrow_gauge|subway)$/.test(t?.railway ?? '') ? 'train' : null;
const SHORT = { tram: 120, train: 300 }; // (m) lines shorter than this get nothing: a siding, a depot track
const key = p => p[0].toFixed(1) + ',' + p[1].toFixed(1);
const seedOf = g => { const h = Math.sin(g[0][0] * 12.9898 + g[0][1] * 78.233 + g.length) * 43758.5453; return h - Math.floor(h); };

// rails: world.js's { g, t } ways → lines { kind, g, cum, L, seed, back, offset, every }: routes a vehicle can run
// whole, from one open end of the network (a terminus, or where the map's data stops) to another, carrying on at each
// switch along the branch that turns least (up to 60°). Branches make more routes over the same track; a track all its
// routes share runs one way, so vehicles never meet head on. A route that would end at a switch (a loop) is left out, so
// nothing appears in the middle of a street.
export function railLines(rails) {
  const ways = rails.map((r, id) => ({ id, g: r.g, kind: kindOf(r.t) })).filter(w => w.kind && w.g.length > 1);
  const ends = new Map(), inner = new Set();
  for (const w of ways) {
    for (const p of [w.g[0], w.g.at(-1)]) { const k = w.kind + key(p); ends.set(k, [...(ends.get(k) || []), w]); }
    for (const p of w.g.slice(1, -1)) inner.add(w.kind + key(p));
  }
  const open = (kind, p) => (ends.get(kind + key(p)) || []).length === 1 && !inner.has(kind + key(p));
  const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const routes = [], seen = new Set();
  for (const w0 of ways) for (const start of [0, 1]) {
    if (!open(w0.kind, start ? w0.g.at(-1) : w0.g[0])) continue;
    const steps = [[w0, !!start]], used = new Set([w0.id]); let ok = false;
    for (;;) {
      const [w, flip] = steps.at(-1), g = flip ? w.g.slice().reverse() : w.g, end = g.at(-1);
      if (open(w.kind, end)) { ok = true; break; }
      const out = unit(g.at(-2), end); let best = null, bestCos = Math.cos(Math.PI / 3);
      for (const v of ends.get(w.kind + key(end)) || []) {
        if (used.has(v.id)) continue;
        const f = key(v.g[0]) !== key(end), vg = f ? v.g.slice().reverse() : v.g, d = unit(vg[0], vg[1]), cos = d[0] * out[0] + d[1] * out[1];
        if (cos > bestCos) { bestCos = cos; best = [v, f]; }
      }
      if (!best) break;
      used.add(best[0].id); steps.push(best);
    }
    const sig = steps.map(([w]) => w.id).sort((a, b) => a - b).join(',');
    if (ok && !seen.has(sig)) { seen.add(sig); routes.push(steps); }
  }
  const way = new Map(), lines = []; // way id → the way it runs (+1 along its geometry, −1 against)
  const geomOf = steps => steps.flatMap(([w, f], i) => (f ? w.g.slice().reverse() : w.g).slice(i ? 1 : 0));
  for (const steps of routes.map(st => [st, cumLen(geomOf(st)).at(-1)]).sort((a, b) => b[1] - a[1]).map(([st]) => st)) {
    const kind = steps[0][0].kind, g = geomOf(steps), cum = cumLen(g), L = cum.at(-1); if (L < SHORT[kind]) continue;
    const seed = seedOf(g), k = KINDS[kind], vote = steps.reduce((n, [w, f]) => n + (way.has(w.id) ? way.get(w.id) * (f ? -1 : 1) : 0), 0);
    const back = vote ? vote < 0 : seed < 0.5;
    for (const [w, f] of steps) if (!way.has(w.id)) way.set(w.id, (f ? -1 : 1) * (back ? -1 : 1));
    lines.push({ kind, g, cum, L, seed, back, offset: seed * k.every * k.v, every: k.every });
  }
  return lines;
}

// Where every car is at time t (s): [{ id, kind, x, z, h, len, width, v, line }] (h as in drive-core.js: 0 = +x,
// z = -sin h). A car shows once all of it is on the line, so vehicles enter and leave a car at a time.
export function railCars(lines, t) {
  const out = [];
  lines.forEach((ln, li) => {
    const k = KINDS[ln.kind], spacing = k.v * ln.every, long = k.cars * (k.len + k.gap), run = (t * k.v + ln.offset) % spacing;
    const first = Math.floor((t * k.v + ln.offset) / spacing);
    for (let n = 0, s = run; s - long <= ln.L; n++, s += spacing) for (let c = 0; c < k.cars; c++) {
      const f = s - c * (k.len + k.gap), r = f - k.len; if (r < 0 || f > ln.L) continue;
      const [fs, rs] = ln.back ? [ln.L - f, ln.L - r] : [f, r], a = pointAt(ln.g, ln.cum, fs), b = pointAt(ln.g, ln.cum, rs);
      out.push({ id: li + ':' + (first - n) + ':' + c, kind: ln.kind, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, h: Math.atan2(-(a[1] - b[1]), a[0] - b[0]), len: k.len, width: k.width, v: k.v, line: li });
    }
  });
  return out;
}

// Which end of its train a car is (its id ends in its place in the train, 0 at the front): 1 the leading car, whose
// driver's cab is at its front; -1 the last, whose cab is at its back (trains run either way round); 0 a car in between.
// A vehicle of one car (a bus) leads. cars: how many cars the train has.
export function carEnd(car, cars) {
  const i = Number(String(car.id).split(':')[2] ?? 0) || 0;
  return cars <= 1 || i === 0 ? 1 : i === cars - 1 ? -1 : 0;
}

// The cars as round bodies every 3 m along them ({ x, z, h, v, r }), for traffic.js and pedestrians.js to keep clear of.
export function railBodies(cars) {
  const out = [];
  for (const c of cars) { const fx = Math.cos(c.h), fz = -Math.sin(c.h); for (let d = -c.len / 2 + 1.5; d <= c.len / 2 - 1.4; d += 3) out.push({ x: c.x + fx * d, z: c.z + fz * d, h: c.h, v: c.v, r: c.width * 0.65 }); }
  return out;
}

// The car whose body covers (x, z), or null.
export function railHit(cars, x, z) {
  for (const c of cars) {
    const dx = x - c.x, dz = z - c.z; if (Math.abs(dx) > c.len || Math.abs(dz) > c.len) continue;
    const cs = Math.cos(c.h), sn = Math.sin(c.h);
    if (Math.abs(dx * cs - dz * sn) < c.len / 2 && Math.abs(dx * sn + dz * cs) < c.width / 2) return c;
  }
  return null;
}

// Whether moving from (ax, az) to (bx, bz) brings you nearer the car's middle line: only that is stopped, so a tram
// that runs into the player's car never traps it.
export function nearer(c, ax, az, bx, bz) {
  const fx = Math.cos(c.h), fz = -Math.sin(c.h), side = (x, z) => { const dx = x - c.x, dz = z - c.z, along = Math.max(-c.len / 2, Math.min(c.len / 2, dx * fx + dz * fz)); return Math.hypot(dx - fx * along, dz - fz * along); };
  return side(bx, bz) < side(ax, az);
}
