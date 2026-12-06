// Road tunnels and underpasses (pure, tested). A mapped road tunnel (a highway with tunnel=yes, not a building passage)
// and the ways joined to it that run below the street (its ramps: layer below 0, or a cutting) become a lower level. The
// floor leaves the ground at every portal (where the group meets the streets; a dead end, as into a car park, stays down) and runs down at
// up to GRADE until it is DEPTH under the street; it is an open cutting while shallow and a covered tube once there is
// room for one (CLEAR). Whatever crosses over it (a street, a path, a railway) must cross where it is covered, and a
// group with no covered part is no tunnel: either way its tunnels stay streets (a short underpass whose ramps aren't
// mapped: the way through stays open), or are left out where a building stands on them (built(g)).
// roadTunnels(roads, over, ground, built) → { drop, segs, low(x, z), cut(half, n) } (roads: split where a ramp leads off a street);
// drop, the tunnel ways left out; low, the
// floor { y, open } under (x, z) or null (world.js driveHeight, bridge-decks.js onLevel); cut, where the ground is cut
// away over the open cuttings (a mask, row by row from -half, for the ground's shader). tunnel-mesh.js draws them.
import { cumLen, densify, gkey, segDist } from './geom.js';
import { cross } from './bridge-decks.js';

export const GRADE = 0.1, DEPTH = 7, CLEAR = 5.4, ROOF = 4.8; // (m: CLEAR the floor's depth that leaves room for the tube, ROOF its ceiling)
export const isTunnel = t => !!t?.tunnel && t.tunnel !== 'no' && t.tunnel !== 'building_passage';
const ramp = t => !isTunnel(t) && !(t?.bridge && t.bridge !== 'no') && (parseInt(t?.layer) < 0 || (!!t?.cutting && t.cutting !== 'no'));
const key = p => p[0].toFixed(2) + ',' + p[1].toFixed(2), CELL = 16;
const NONE = { drop: new Set(), segs: [], low: () => null, cut: () => null };

// A tunnel's end that runs straight on into one street (no junction there): the first RAMP m of that street become its
// ramp (the way split there), so the tube is deep enough where the tunnel is mapped (OSM maps the covered part).
const RAMP = (CLEAR + 0.3) / GRADE;
function approaches(roads) {
  const at = new Map(), out = new Set();
  for (const r of roads) for (const p of r.g) { const k = key(p); if (!at.has(k)) at.set(k, new Set()); at.get(k).add(r); }
  for (const r of roads.filter(r => isTunnel(r.t) && r.g.length > 1)) for (const p of [r.g[0], r.g.at(-1)]) {
    const by = [...at.get(key(p))].filter(o => o !== r); if (by.length !== 1) continue;
    const o = by[0], k = key(p), first = key(o.g[0]) === k; if (isTunnel(o.t) || ramp(o.t) || out.has(o) || (!first && key(o.g.at(-1)) !== k)) continue;
    const g = first ? o.g : o.g.slice().reverse(), ids = o.nodes && (first ? o.nodes : o.nodes.slice().reverse());
    if (cumLen(g).at(-1) <= RAMP + 10) { out.add(o); continue; } // (short: all of it)
    let d = 0, i = 1; for (; i < g.length; i++) { const l = Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]); if (d + l > RAMP) break; d += l; }
    const l = Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]), f = (RAMP - d) / l, cut = [g[i - 1][0] + (g[i][0] - g[i - 1][0]) * f, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * f];
    const near = { ...o, g: [...g.slice(0, i), cut], nodes: ids && [...ids.slice(0, i), null] }, far = { ...o, g: [cut, ...g.slice(i)], nodes: ids && [null, ...ids.slice(i)] };
    for (const q of [near, far]) if (!first) { q.g.reverse(); q.nodes?.reverse(); } // (each keeps its way's direction: a one-way street)
    roads.splice(roads.indexOf(o), 1, ...(first ? [near, far] : [far, near])); out.add(near);
  }
  return out;
}

export function roadTunnels(roads, over, ground, built = () => false) {
  if (!roads.some(r => isTunnel(r.t))) return NONE;
  const lead = approaches(roads), cand = roads.filter(r => r.g.length > 1 && (isTunnel(r.t) || ramp(r.t) || lead.has(r)));
  const nodes = new Map(), all = [];
  const node = p => { const k = key(p); let n = nodes.get(k); if (!n) { nodes.set(k, n = { p, nb: [], ways: new Set(), end: 0, comp: -1, v: -Infinity }); all.push(n); } return n; };
  for (const r of cand) {
    const pts = densify(r.g, 4).map(node); pts[0].end++; pts.at(-1).end++;
    for (let i = 0; i < pts.length; i++) { pts[i].ways.add(r); if (i) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]); a.nb.push([b, l, r]); b.nb.push([a, l, r]); } }
  }
  // groups of ways joined below the street; a portal is a way's end that meets no other of them
  const comps = [];
  for (const n0 of all) {
    if (n0.comp >= 0) continue;
    const c = { id: comps.length, nodes: [], bad: false }; comps.push(c);
    for (const st = [n0]; st.length; ) { const n = st.pop(); if (n.comp >= 0) continue; n.comp = c.id; c.nodes.push(n); for (const [m] of n.nb) if (m.comp < 0) st.push(m); }
  }
  for (const n of all) n.g = ground(n.p[0], n.p[1]);
  // the floor: down from every portal at GRADE (the highest such line wins), never deeper than DEPTH under the ground
  const heap = [], push = n => { heap.push(n); for (let i = heap.length - 1; i; ) { const j = (i - 1) >> 1; if (heap[j].v >= heap[i].v) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ; ) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l].v > heap[m].v) m = l; if (r < heap.length && heap[r].v > heap[m].v) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  const streets = new Set(roads.filter(r => !cand.includes(r)).flatMap(r => r.g.map(key))); // (a way's end that meets none: a dead end, underground)
  for (const n of all) if (n.end) { if (streets.has(key(n.p)) || ![...n.ways].some(r => isTunnel(r.t))) { n.portal = true; n.v = n.g; push(n); } else if (n.end === 1 && n.ways.size === 1) n.dead = true; } // (twin bores share their portals; a ramp's end is at the street)
  for (const done = new Set(); heap.length; ) {
    const n = pop(); if (done.has(n)) continue; done.add(n);
    for (const [m, l] of n.nb) if (n.v - GRADE * l > m.v) { m.v = n.v - GRADE * l; push(m); }
  }
  for (const n of all) { n.y = Math.min(n.g, Math.max(n.g - DEPTH, n.v)); n.open = n.g - n.y < CLEAR; }
  for (const c of comps) c.bad = !c.nodes.some(n => n.portal) || c.nodes.every(n => n.open) || ![...new Set(c.nodes.flatMap(n => [...n.ways]))].some(r => isTunnel(r.t));
  // the segments, in a grid; then nothing may cross over an open part
  const segs = [], grid = new Map(), seen = new Set();
  for (const a of all) for (const [b, , r] of a.nb) {
    const k = a.comp + ':' + [key(a.p), key(b.p)].sort().join(); if (seen.has(k)) continue; seen.add(k);
    const s = { ax: a.p[0], az: a.p[1], dx: b.p[0] - a.p[0], dz: b.p[1] - a.p[1], a, b, r, comp: comps[a.comp], w: r.hw + 0.3, open: a.open || b.open };
    s.l2 = s.dx * s.dx + s.dz * s.dz || 1e-9; segs.push(s);
    for (let i = Math.floor((Math.min(a.p[0], b.p[0]) - s.w) / CELL); i <= Math.floor((Math.max(a.p[0], b.p[0]) + s.w) / CELL); i++)
      for (let j = Math.floor((Math.min(a.p[1], b.p[1]) - s.w) / CELL); j <= Math.floor((Math.max(a.p[1], b.p[1]) + s.w) / CELL); j++) { const g = gkey(i, j); if (!grid.has(g)) grid.set(g, []); grid.get(g).push(s); }
  }
  const mine = new Set(cand);
  for (const o of [...roads.filter(r => !mine.has(r)), ...over]) {
    if (isTunnel(o.t) || o.g.length < 2) continue;
    for (let i = 1; i < o.g.length; i++) {
      const p = o.g[i - 1], q = o.g[i], near = new Set();
      for (let x = Math.floor(Math.min(p[0], q[0]) / CELL); x <= Math.floor(Math.max(p[0], q[0]) / CELL); x++)
        for (let z = Math.floor(Math.min(p[1], q[1]) / CELL); z <= Math.floor(Math.max(p[1], q[1]) / CELL); z++) for (const s of grid.get(gkey(x, z)) ?? []) near.add(s);
      for (const s of near) {
        if (s.comp.bad) continue;
        const t = cross(s.a.p, s.b.p, p, q); if (t === null) continue;
        const y = s.a.y + (s.b.y - s.a.y) * t, g = s.a.g + (s.b.g - s.a.g) * t;
        if (g - y < CLEAR) s.comp.bad = true; // (it would cross the open cutting)
      }
    }
  }
  const kept = segs.filter(s => !s.comp.bad), drop = new Set();
  for (const s of segs) if (s.comp.bad) { if (isTunnel(s.r.t) && built(s.r.g)) drop.add(s.r); } else { s.r.tunnel = true; s.r.walk = false; } // (one that can't be built is a street, unless a building stands on it)
  if (!kept.length) return { ...NONE, drop };
  for (const [g, L] of grid) { const k = L.filter(s => !s.comp.bad); if (k.length) grid.set(g, k); else grid.delete(g); }
  function low(x, z) {
    const L = grid.get(gkey(Math.floor(x / CELL), Math.floor(z / CELL))); if (!L) return null;
    let best = null, near = Infinity;
    for (const s of L) { const [d, t] = segDist(x, z, s); if (d <= s.w && d < near) { near = d; best = { y: s.a.y + (s.b.y - s.a.y) * t, open: s.open }; } }
    return best;
  }
  function cut(half, n) { // 255 over the open cuttings where deeper than 0.25 m, out to 0.75 m past the walls, which their coping covers
    const m = new Uint8Array(n * n), cell = 2 * half / n, cap = p => p.open && p.g - p.y >= 0.25 && p.nb.every(([q]) => q.open && q.g - q.y >= 0.25);
    for (const s of kept) {
      const da = s.a.g - s.a.y, db = s.b.g - s.b.y;
      if (!s.open || Math.max(da, db) < 0.25) continue;
      const deep = (x, z) => { const t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2; return (t >= 0 || cap(s.a)) && (t <= 1 || cap(s.b)) && da + (db - da) * Math.max(0, Math.min(1, t)) >= 0.25; }; // (round ends only inside the cutting: none reaching into the street at a portal, or over the tube at its mouth)
      const R = s.w + 0.75, i0 = Math.max(0, Math.floor((Math.min(s.ax, s.ax + s.dx) - R + half) / cell)), i1 = Math.min(n - 1, Math.floor((Math.max(s.ax, s.ax + s.dx) + R + half) / cell));
      const j0 = Math.max(0, Math.floor((Math.min(s.az, s.az + s.dz) - R + half) / cell)), j1 = Math.min(n - 1, Math.floor((Math.max(s.az, s.az + s.dz) + R + half) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = -half + (i + 0.5) * cell, z = -half + (j + 0.5) * cell; if (segDist(x, z, s)[0] <= R && deep(x, z)) m[j * n + i] = 255; }
    }
    return m;
  }
  return { drop, segs: kept, low, cut };
}
