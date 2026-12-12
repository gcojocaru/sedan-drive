// Traffic signs and the road markings that go with them (pure, tested): stop and give-way signs where the map has the
// nodes, else give way (stop in North America) on the minor arms of junctions without lights and on the ways into a
// roundabout; a speed-limit sign where maxspeed changes; one-way and no-entry signs where a one-way street meets a
// junction; and turn arrows from turn:lanes on each lane before the junction, laid out as road-layout.js lays the lanes.
// roadRules() plans them on the prepared roads (road-layout.js prepareRoads) before the markings are painted;
// placeSigns() then stands each sign on the first of its spots that is free, once the street furniture is known.
import { mappedStops, nodeKey, signalled } from './road-layout.js';

const RANK = { motorway: 7, trunk: 6, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 2, living_street: 1, service: 0 };
export const rankOf = type => { const base = String(type).replace(/_link$/, ''); return (RANK[base] ?? 1) - (base !== type ? 0.5 : 0); };
const FAST = /^(motorway|trunk)(_link)?$/; // (signed as motorways, not one-way streets)
const ONE = /^(yes|1|true|-1)$/;
export const SIGN_H = 2.3; // m: the middle of a plate above the ground

// Does a mapped highway=crossing give people priority, as a zebra does? Marked crossings without lights (crossing=zebra,
// uncontrolled or marked, or zebra or ladder markings); not one with lights, one that's unmarked, or one without tags.
export function isZebra(t = {}) {
  if (/^(traffic_signals|unmarked|no|informal)$/.test(t.crossing || '') || t['crossing:signals'] === 'yes' || t['crossing:markings'] === 'no') return false;
  return /^(zebra|uncontrolled|marked)$/.test(t.crossing || '') || t.crossing_ref === 'zebra' || /^(zebra|ladder)/.test(t['crossing:markings'] || '');
}

// signStyle(country, region): 'na' (North America: STOP, YIELD, DO NOT ENTER, ONE WAY, SPEED LIMIT), 'gb' (GIVE WAY in
// the triangle) or 'eu' (the European signs without words but STOP).
export const signStyle = (country, region) => region === 'North American' ? 'na' : country === 'GB' ? 'gb' : 'eu';

// maxspeed → { n, mph } or null: '50', '30 mph'; implicit values such as 'FR:urban', 'walk' or 'none' aren't signed
export function speedOf(v) {
  const m = /^\s*(\d{1,3})\s*(mph)?\s*$/.exec(v || ''); if (!m) return null;
  const n = +m[1]; return n >= 5 && n <= 130 ? { n, mph: !!m[2] } : null;
}
const speedKey = (t, dir) => { const s = speedOf(t[dir > 0 ? 'maxspeed:forward' : 'maxspeed:backward'] || t.maxspeed); return s ? s.n + (s.mph ? 'mph' : '') : ''; };

// turn:lanes → for each lane, left to right, the arrows painted on it: { left, through, right } (none: null)
export function turnLanes(v) {
  if (!v) return [];
  return v.split('|').map(lane => {
    const k = { left: false, through: false, right: false };
    for (const w of lane.split(';').map(s => s.trim())) {
      if (/^(slight_|sharp_)?left$/.test(w)) k.left = true; else if (/^(slight_|sharp_)?right$/.test(w)) k.right = true; else if (w === 'through') k.through = true;
    }
    return k.left || k.through || k.right ? k : null;
  });
}

// One lane arrow, 5 m long (stretched, as painted ones are, to be read at a low angle), in its own frame: x along the
// lane from the tail to the tip, y to the left. → triangles [[x, y] × 3]
export function arrowShape({ left, through, right }) {
  const T = [], W = 0.08;
  const stroke = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * W, ny = (b[0] - a[0]) / l * W; const p = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]; T.push([p[0], p[1], p[2]], [p[0], p[2], p[3]]); };
  const head = (b, ux, uy, len, hw) => T.push([[b[0] - uy * hw, b[1] + ux * hw], [b[0] + uy * hw, b[1] - ux * hw], [b[0] + ux * len, b[1] + uy * len]]);
  if (through) { stroke([0, 0], [3.6, 0]); head([3.5, 0], 1, 0, 1.5, 0.36); }
  else stroke([0, 0], [2.6, 0]);
  for (const s of [left && 1, right && -1].filter(Boolean)) { const x0 = through ? 1.6 : 2.5, e = [x0 + 0.45, 0.45 * s], u = Math.SQRT1_2; stroke([x0, 0], e); head(e, u, u * s, 0.65, 0.26); }
  const ys = T.flat().map(p => p[1]), mid = (Math.min(...ys) + Math.max(...ys)) / 2; // (a turn only arrow centred on the lane)
  return T.map(tri => tri.map(([x, y]) => [x, y - mid]));
}

// roads, junctions: road-layout.js prepareRoads (roads with lanes, distances and gaps). stops: the map's stop and
// give_way nodes ({ id, p, tags }). signals: the mapped traffic_signals points ([] puts lights where traffic.js does).
// → { signs: [{ kind, value, spots: [[x, z], …], dx, dz }] (kind: stop, give_way, no_entry, one_way, speed; the face
// turned towards (dx, dz), spots best first), lines: [{ road, kind, a, b, dx, dz }] (stop or give-way lines across the lanes
// coming in, (dx, dz) the way that traffic comes), arrows: [{ road, tris }] }. No sign stands on a tunnel's or a bridge's street.
export function roadRules(roads, junctions, { stops = [], signals = [], style = 'eu' } = {}) {
  const signs = [], lines = [], arrows = [], ok = r => !r.tunnel && !(r.t.bridge && r.t.bridge !== 'no');
  // the spots a sign may stand on: by p, on the kerb (k: -1 the far one) of traffic going along t, then up to 6 m back
  // against the traffic (way 1) or on with it (-1), and each a little further out
  function spots(r, p, t, k, way) {
    const side = r.lanes.side * k, out = r.hw + (r.walk ? 0.45 : 0.8), o = [];
    for (const back of [0, 1.5, 3, 4.5, 6]) for (const more of [0, 0.4]) {
      const q = [p[0] - t[0] * back * way, p[1] - t[1] * back * way], d = out + more;
      o.push([q[0] - t[1] * side * d, q[1] + t[0] * side * d]);
    }
    return o;
  }
  const sign = (kind, r, p, t, k = 1, value = null, way = 1) => ok(r) && signs.push({ kind, value, spots: spots(r, p, t, k, way), dx: -t[0], dz: -t[1] });
  // mapped stops and give ways: a line across the lanes and the sign at their kerb
  const near = [];
  for (const bar of mappedStops(roads, junctions, stops.filter(s => s.tags.highway === 'stop' || s.tags.highway === 'give_way'))) {
    const kind = bar.kind === 'give_way' ? 'give_way' : 'stop', t = [bar.dx, bar.dz];
    lines.push({ road: bar.road, kind, a: bar[0], b: bar[1], dx: bar.dx, dz: bar.dz }); sign(kind, bar.road, bar.p, t); near.push(bar.p);
  }
  // junctions: who gives way where nothing is mapped, one-way streets' ends, the turn arrows coming in
  const js = junctions.map(arms => ({ p: arms[0].road.g[arms[0].i], arms: arms.map(a => ({ r: a.road, u: [a.dx, a.dz], a })) }));
  const lit = signalled(js, signals);
  for (const j of js) {
    const arms = j.arms.map(a => a.a), mapped = near.some(p => Math.hypot(p[0] - j.p[0], p[1] - j.p[1]) < 30);
    const ring = arms.some(a => a.road.t.junction === 'roundabout'), top = Math.max(...arms.map(a => rankOf(a.road.type)));
    for (const a of arms) {
      const r = a.road, L = r.lanes, dir = -a.direction, d = [a.dx, a.dz], t = [-a.dx, -a.dz]; // (t: the way traffic comes in)
      const comes = !L.one || L.one === dir, setback = a.clear + 1;
      // give way: into a roundabout, or a minor street onto a greater one, at a junction without lights or mapped signs
      if (comes && !lit.has(j) && !mapped && r.type !== 'service' && setback + 4 < a.available && (ring ? r.t.junction !== 'roundabout' : rankOf(r.type) < top)) {
        const kind = style === 'na' && !ring ? 'stop' : 'give_way', p = [j.p[0] + d[0] * setback, j.p[1] + d[1] * setback];
        const start = L.shift + L.edge * dir * L.side, end = start - dir * L.side * L.width * ((dir > 0 ? L.forward : L.backward) || 1), f = [d[0] * -dir, d[1] * -dir]; // (f: the road's own forward)
        lines.push({ road: r, kind, a: [p[0] - f[1] * start, p[1] + f[0] * start], b: [p[0] - f[1] * end, p[1] + f[0] * end], dx: t[0], dz: t[1] });
        sign(kind, r, p, t);
      }
      // a one-way street: ONE WAY facing those turning into it, NO ENTRY (on both kerbs of a wide one) where it ends
      if (L.one && ONE.test(r.t.oneway || '') && !ring && !FAST.test(r.type) && a.available > a.clear + 6) {
        const into = L.one === a.direction, p = [j.p[0] + d[0] * (a.clear + 1.5), j.p[1] + d[1] * (a.clear + 1.5)];
        const on = arms.some(b => b !== a && b.road.lanes.one === b.direction && b.dx * a.dx + b.dz * a.dz < -0.85); // (the street carries on, one way, across the junction)
        if (into) sign('one_way', r, p, d, 1, null, -1);
        else if (!on) for (const k of r.hw >= 3.5 ? [1, -1] : [1]) sign('no_entry', r, p, d, k, null, -1);
      }
      if (comes) arrows.push(...laneArrows(r, a, dir));
    }
  }
  // speed limits: where a street begins with a limit unlike the one of the way it carries on from (or, at a junction
  // it starts from, unlike all of them), for traffic setting off along it
  const at = new Map();
  for (const r of roads) for (const i of [0, r.g.length - 1]) { const k = nodeKey(r, i); if (!at.has(k)) at.set(k, []); at.get(k).push({ r, i }); }
  for (const r of roads) {
    const len = r.distances.at(-1); if (len < 30) continue;
    for (const [i, dir] of [[0, 1], [r.g.length - 1, -1]]) {
      const v = speedKey(r.t, dir); if (!v || (r.lanes.one && r.lanes.one !== dir)) continue;
      const others = at.get(nodeKey(r, i)).filter(o => o.r !== r); if (!others.length) continue;
      const out = unit(r.g[i], r.g[i + dir]), from = others.map(o => ({ o, u: unit(o.r.g[o.i], o.r.g[o.i ? o.i - 1 : 1]) }));
      const prev = from.find(f => f.u[0] * out[0] + f.u[1] * out[1] < -0.85); // the way it carries on from
      const was = o => speedKey(o.r.t, o.i ? 1 : -1); // (the way o's traffic came, towards this node)
      if (prev ? was(prev.o) === v : from.some(f => was(f.o) === v)) continue;
      const s = Math.min(14, len / 3), p = along(r, dir > 0 ? s : len - s), sp = speedOf(r.t[dir > 0 ? 'maxspeed:forward' : 'maxspeed:backward'] || r.t.maxspeed);
      sign('speed', r, p.p, [p.f[0] * dir, p.f[1] * dir], 1, sp.n, -1);
    }
  }
  return { signs, lines, arrows };
}

const unit = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
function along(r, s) { // the point s m along road r and its forward direction
  const D = r.distances; let i = 0; while (i < D.length - 2 && D[i + 1] < s) i++;
  const f = unit(r.g[i], r.g[i + 1]), k = s - D[i]; return { p: [r.g[i][0] + f[0] * k, r.g[i][1] + f[1] * k], f };
}

// The arrows on the lanes of road r coming into a junction at its arm a, travelling dir along the road: one set with the
// tips 2.5 m short of the markings' end (5 m on a street with sidewalks, past the crosswalk), another 25 m behind it
// where there is room before the junction behind.
function laneArrows(r, a, dir) {
  const L = r.lanes, n = dir > 0 ? L.forward : L.backward;
  const k = turnLanes(r.t[L.one ? 'turn:lanes' : dir > 0 ? 'turn:lanes:forward' : 'turn:lanes:backward'] || (L.one ? '' : r.t['turn:lanes'] && n === L.total ? r.t['turn:lanes'] : ''));
  if (!n || k.length !== n || L.width < 2.2) return [];
  const out = [], s0 = r.distances[a.i], len = r.distances.at(-1);
  for (const back of [a.clear + (r.walk ? 5 : 2.5), a.clear + (r.walk ? 5 : 2.5) + 25]) {
    const tip = s0 + a.direction * back, tail = tip + a.direction * 5, lo = Math.min(tip, tail), hi = Math.max(tip, tail);
    if (lo < 0 || hi > len || r.gaps.some(([g0, g1]) => g0 < hi && g1 > lo)) break;
    const { p, f } = along(r, (tip + tail) / 2), t = [f[0] * dir, f[1] * dir], left = [t[1], -t[0]], tris = [];
    k.forEach((lane, i) => {
      if (!lane) return;
      const j = L.side > 0 ? n - 1 - i : i, off = L.shift + dir * L.side * (L.edge - (j + 0.5) * L.width); // (j: lanes counted from the kerb)
      const c = [p[0] - f[1] * off - t[0] * 2.5, p[1] + f[0] * off - t[1] * 2.5]; // (the tail, in the lane's middle)
      for (const tri of arrowShape(lane)) tris.push(tri.map(([x, y]) => [c[0] + t[0] * x + left[0] * y, c[1] + t[1] * x + left[1] * y]));
    });
    if (tris.length) out.push({ road: r, tris });
  }
  return out;
}

// A stop or give-way line → triangles: a solid bar 0.4 m wide, or give way's dashes, 0.5 m on and 0.3 m off.
export function lineTris({ kind, a, b }) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-u[1], u[0]], T = [];
  const piece = (s, e, w) => { const p = k => [a[0] + u[0] * k, a[1] + u[1] * k], A = p(s), B = p(e), q = [[A[0] + n[0] * w, A[1] + n[1] * w], [B[0] + n[0] * w, B[1] + n[1] * w], [B[0] - n[0] * w, B[1] - n[1] * w], [A[0] - n[0] * w, A[1] - n[1] * w]]; T.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]); };
  if (kind === 'stop') piece(0, l, 0.2); else for (let s = 0.1; s < l - 0.2; s += 0.8) piece(s, Math.min(l, s + 0.5), 0.15);
  return T;
}

// signs (roadRules) → [{ kind, value, x, z, dx, dz }]: each on the first of its spots where free(x, z) and no other
// post stands within 1.4 m (taken: posts already there, [x, z]); a sign with no such spot is left out.
export function placeSigns(signs, free, taken = []) {
  const posts = taken.slice(), out = [];
  for (const s of signs) {
    const q = s.spots.find(([x, z]) => free(x, z) && !posts.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 1.4 ** 2));
    if (!q) continue;
    posts.push(q); out.push({ kind: s.kind, value: s.value, x: q[0], z: q[1], dx: s.dx, dz: s.dz });
  }
  return out;
}
