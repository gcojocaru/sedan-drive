// A sparse 4 m mesh aligned with the DEM triangles. Both render and tyre heights
// use this mesh, including the approaches at intersections beside a river.
import { bbox, cumLen, densify, gkey, segDist } from './geom.js';

function fade(distance, reach) {
  const t = Math.min(1, distance / reach);
  return (1-t)*(1-t)*(1+2*t);
}

export function bridgeDecks(ways, ground, waterAt, extent = 640) {
  const step = 4, stride = 2 * extent / step + 1;
  const lifts = new Map(), banks = new Map(), bounds = [], crossings = [];
  const key = (x,z) => (z + extent) / step * stride + (x + extent) / step;

  const wet = new Map();
  const isWet = (x,z) => {
    const k = key(x,z);
    if (!wet.has(k)) wet.set(k, Number.isFinite(waterAt(x,z)));
    return wet.get(k);
  };
  for (const road of ways) {
    if (!road.t.bridge || road.t.bridge === 'no' || road.g.length < 2) continue;
    const g = road.g, stations = cumLen(g), length = stations.at(-1);
    if (!length) continue;
    const samples = densify(g, 4);
    const levels = samples.map(([x,z]) => waterAt(x,z) ?? -Infinity);
    let water = -Infinity;
    for (const level of levels) water = Math.max(water,level);
    if (!Number.isFinite(water)) continue;
    // high over the dry ground under it as well (a viaduct across a valley with a stream in it): lifting the land round
    // it to the deck would fill the valley, so dryDecks carries it as a second level instead
    const g0 = ground(...g[0]), g1 = ground(...g.at(-1)), along = cumLen(samples), run = along.at(-1) || 1;
    if (samples.some(([x,z],i) => !Number.isFinite(levels[i]) && g0 + (g1-g0)*along[i]/run - ground(x,z) >= 4)) continue;
    crossings.push({road, samples, levels});
    const deck = water + 4;
    const start = Math.max(ground(...g[0]), deck), end = Math.max(ground(...g.at(-1)), deck);
    const width = road.hw + (road.walk ? 2.2 : 0) + step;
    // Give every bank connection enough run for a gradual change of grade.
    const rise = Math.max(start - ground(...g[0]), end - ground(...g.at(-1)));
    const reach = Math.max(40, Math.min(120, 12 * rise));
    for (let i = 1; i < g.length; i++) {
      const [ax,az] = g[i-1], [bx,bz] = g[i], len = stations[i]-stations[i-1];
      if (!len) continue;
      const dx = (bx-ax)/len, dz = (bz-az)/len, pad = width + reach;
      const minX = Math.max(-extent,step*Math.floor((Math.min(ax,bx)-pad)/step));
      const maxX = Math.min(extent,step*Math.ceil((Math.max(ax,bx)+pad)/step));
      const minZ = Math.max(-extent,step*Math.floor((Math.min(az,bz)-pad)/step));
      const maxZ = Math.min(extent,step*Math.ceil((Math.max(az,bz)+pad)/step));
      bounds.push([minX-step,maxX+step,minZ-step,maxZ+step]);
      for (let z=minZ; z<=maxZ; z+=step) for (let x=minX; x<=maxX; x+=step) {
        const along = (x-ax)*dx + (z-az)*dz;
        const across = Math.max(0, Math.abs((x-ax)*dz-(z-az)*dx)-width);
        const beyond = Math.max(0,-along,along-len);
        const distance = Math.hypot(across,beyond);
        if (distance >= reach) continue;
        const t = (stations[i-1]+Math.max(0,Math.min(len,along)))/length;
        const wetNode = isWet(x,z);
        const blend = wetNode ? fade(distance,step) : fade(distance,reach);
        const lift = (start+(end-start)*t-ground(x,z))*blend;
        const k = key(x,z);
        if (lift > (lifts.get(k) ?? 0)) lifts.set(k,lift);
      }
    }
  }
  // Carry the approaches into sidewalks, building foundations and verges.
  // Keep submerged ground below the span.
  for (const [k,lift] of lifts) {
    const x = k%stride*step-extent, z = Math.floor(k/stride)*step-extent;
    if (!isWet(x,z)) banks.set(k,lift);
  }
  function sampler(nodes) {
    return (x,z) => {
      const base = ground(x,z);
      if (Math.abs(x)>=extent || Math.abs(z)>=extent) return base;
      const gx = Math.floor(x/step)*step, gz = Math.floor(z/step)*step;
      const u=(x-gx)/step, v=(z-gz)/step, k=key(gx,gz);
      const a=nodes.get(k)??0, b=nodes.get(k+1)??0, c=nodes.get(k+stride)??0, d=nodes.get(k+stride+1)??0;
      return base + (u>=v ? a+(b-a)*u+(d-b)*v : a+(c-a)*v+(d-c)*u);
    };
  }
  function stepFor(poly) {
    const xs=poly.map(p=>p[0]), zs=poly.map(p=>p[1]);
    const x0=Math.min(...xs), x1=Math.max(...xs), z0=Math.min(...zs), z1=Math.max(...zs);
    return bounds.some(([a,b,c,d])=>x1>=a && x0<=b && z1>=c && z0<=d) ? step : 32;
  }
  const surface = {active:lifts.size>0, step, extent, stepFor};
  return {...surface, height:sampler(lifts), banks:{...surface,height:sampler(banks)}, crossings};
}

// Bridges over land (a viaduct across a valley; bridgeDecks lifts only those over water). Each deck runs straight from the
// ground at one end to the ground at the other, bridge ways that continue one another joined into one line; one that never
// clears the ground by 2 m (a span over a level street) stays on the ground as before. Unlike the water decks these are a
// second level, with the ground still under them: top(x, z) is the deck there (null off the decks and where it's below the
// ground). crossings: for bridge-mesh.js, in bridgeDecks' shape. skip: the ways bridgeDecks already lifted.
// under: [{ g, clear }], the lines that may pass under a deck (streets, paths, railways): where one does, the deck rises
// to clear it by `clear` m (the terrain is smoothed, so the dip a street runs through comes out too shallow), climbing
// from each end at no more than GRADE.
const GRADE = 0.08, SIDE = 15; // the steepest climb to clear what runs under; how far beside a road bridge its sidewalk may run (m)
export function cross(p, q, r, s) { // where segment pq crosses rs: t along pq; not at rs's ends (a street joining there)
  const dx = q[0] - p[0], dz = q[1] - p[1], ex = s[0] - r[0], ez = s[1] - r[1], den = dx * ez - dz * ex;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((r[0] - p[0]) * ez - (r[1] - p[1]) * ex) / den, u = ((r[0] - p[0]) * dz - (r[1] - p[1]) * dx) / den;
  return t >= 0 && t < 1 && u > 1e-6 && u < 1 - 1e-6 ? t : null;
}
export function dryDecks(ways, ground, skip = new Set(), under = []) {
  const bridges = ways.filter(r => r.t.bridge && r.t.bridge !== 'no' && r.g.length > 1 && !skip.has(r));
  const key = p => p[0].toFixed(2) + ',' + p[1].toFixed(2), ends = new Map(), used = new Set(), chains = [];
  for (const r of bridges) for (const p of [r.g[0], r.g.at(-1)]) { const k = key(p); ends.set(k, [...(ends.get(k) ?? []), r]); }
  const next = p => { const L = ends.get(key(p)); return L?.length === 2 ? L.find(r => !used.has(r)) : null; }; // (only where two meet: a plain continuation)
  for (const r of bridges) {
    if (used.has(r)) continue;
    used.add(r); let g = r.g.slice(); const roads = [r];
    for (let n; (n = next(g.at(-1))); ) { used.add(n); roads.push(n); g = g.concat((key(n.g[0]) === key(g.at(-1)) ? n.g : n.g.slice().reverse()).slice(1)); }
    for (let n; (n = next(g[0])); ) { used.add(n); roads.unshift(n); g = (key(n.g.at(-1)) === key(g[0]) ? n.g : n.g.slice().reverse()).slice(0, -1).concat(g); }
    chains.push({ g, roads, drive: roads.some(r => r.drive) });
  }
  chains.sort((p, q) => q.drive - p.drive); // roads first: a sidewalk mapped as its own bridge beside one takes its deck
  const CELL = 16, grid = new Map(), crossings = [], driveSegs = [];
  for (const r of ways) if (r.drive && skip.has(r)) for (let i = 1; i < r.g.length; i++) { // a road bridge over water: its deck is part of the ground
    const [ax, az] = r.g[i - 1], [bx, bz] = r.g[i], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    driveSegs.push({ ax, az, dx, dz, l2: len * len || 1e-9, s0: 0, len, deck: s => ground(ax + dx * s / (len || 1), az + dz * s / (len || 1)) });
  }
  for (const { g, roads, drive } of chains) {
    const st = cumLen(g), len = st.at(-1);
    if (!len) continue;
    const a = ground(...g[0]), b = ground(...g.at(-1)), peaks = [];
    const box = bbox(g), near = under.filter(u => { const k = u.box ??= bbox(u.g); return k.x0 <= box.x1 && k.x1 >= box.x0 && k.z0 <= box.z1 && k.z1 >= box.z0; });
    for (let i = 1; i < g.length; i++) for (const u of near) for (let j = 1; j < u.g.length; j++) {
      const t = cross(g[i - 1], g[i], u.g[j - 1], u.g[j]); if (t === null) continue;
      const s = st[i - 1] + t * (st[i] - st[i - 1]), x = g[i - 1][0] + (g[i][0] - g[i - 1][0]) * t, z = g[i - 1][1] + (g[i][1] - g[i - 1][1]) * t;
      const need = ground(x, z) + u.clear, reach = Math.min(a + GRADE * s, b + GRADE * (len - s));
      if (reach < need - 1e-6) continue; // can't climb in time to clear what runs underneath: no deck at this crossing
      peaks.push([s, Math.min(need, reach)]);
    }
    // straight from end to end, or from each end up to each crossing's clearance and on to the other end, whichever is higher
    let deck = s => peaks.reduce((h, [p, y]) => Math.max(h, s <= p ? a + (y - a) * s / (p || 1) : y + (b - y) * (s - p) / ((len - p) || 1)), a + (b - a) * s / len);
    const samples = densify(g, 4), ss = cumLen(samples);
    if (!drive) { // a footway or cycleway mapped beside a road bridge (its sidewalk) is the same deck: at the road's level
      const box = bbox(g), by = driveSegs.filter(r => Math.min(r.ax, r.ax + r.dx) - 20 < box.x1 && Math.max(r.ax, r.ax + r.dx) + 20 > box.x0 && Math.min(r.az, r.az + r.dz) - 20 < box.z1 && Math.max(r.az, r.az + r.dz) + 20 > box.z0);
      const beside = ([x, z]) => { let best = null, near = SIDE; for (const r of by) { const [d, t] = segDist(x, z, r); if (d < near && t > 0 && t < 1) { near = d; best = r.deck(r.s0 + t * r.len); } } return best; };
      const lv = samples.map(beside);
      if (lv.filter(v => v !== null).length >= 0.8 * lv.length) {
        const own = deck, ys = lv.map((v, i) => v ?? own(ss[i]));
        deck = s => { let i = 1; while (i < ss.length - 1 && ss[i] < s) i++; const t = Math.max(0, Math.min(1, (s - ss[i - 1]) / ((ss[i] - ss[i - 1]) || 1))); return ys[i - 1] + (ys[i] - ys[i - 1]) * t; };
      }
    }
    if (!samples.some((p, i) => deck(ss[i]) - ground(...p) >= 2)) continue;
    const widest = roads.reduce((w, r) => r.hw + (r.walk ? 2.2 : 0) > w.hw + (w.walk ? 2.2 : 0) ? r : w), w = widest.hw + (widest.walk ? 2.2 : 0) + 1.5;
    crossings.push({ road: widest, samples, levels: samples.map(() => 0) });
    for (let i = 1; i < g.length; i++) {
      const [ax, az] = g[i - 1], [bx, bz] = g[i], s = { ax, az, dx: bx - ax, dz: bz - az, s0: st[i - 1], len: st[i] - st[i - 1], deck, w };
      s.l2 = s.dx * s.dx + s.dz * s.dz || 1e-9;
      if (drive) driveSegs.push(s);
      for (let ix = Math.floor((Math.min(ax, bx) - w) / CELL); ix <= Math.floor((Math.max(ax, bx) + w) / CELL); ix++)
        for (let iz = Math.floor((Math.min(az, bz) - w) / CELL); iz <= Math.floor((Math.max(az, bz) + w) / CELL); iz++) {
          const k = gkey(ix, iz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s);
        }
    }
  }
  function top(x, z) {
    const L = grid.get(gkey(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!L) return null;
    let best = null, near = Infinity;
    for (const s of L) { const [d, t] = segDist(x, z, s); if (d <= s.w && d < near) { near = d; best = s.deck(s.s0 + t * s.len); } }
    return best !== null && best > ground(x, z) ? best : null;
  }
  return { active: crossings.length > 0, top, crossings };
}

// The levels: height(x, z, y) is the deck for whatever is on it (at most 1.5 m under it: driving up from its end keeps you
// on it), the floor of a tunnel (low, road-tunnels.js) for whatever is down there (within 2.5 m of it) and everywhere over
// its open cutting, which has no street over it, else the ground; with no y (things that stand on the ground: buildings,
// trees, signals) the ground.
export const onLevel = (ground, top, low) => (x, z, y) => {
  if (y === undefined) return ground(x, z);
  const f = low?.(x, z);
  if (f && (f.open || y <= f.y + 2.5)) return f.y;
  const t = top(x, z);
  return t !== null && y >= t - 1.5 ? t : ground(x, z);
};
