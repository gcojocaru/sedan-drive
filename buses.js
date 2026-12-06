// Buses on the mapped bus lines (pure, tested). busRoutes() reads each `route=bus` relation's stops, in order, from the
// map data; busLines() drives them stop to stop along traffic's lanes (traffic.js routeTo), so a bus keeps the kerbside
// lane, turns through junctions as cars do and pulls up at each stop. createBuses() runs them: one sets off from the
// line's first stop every few minutes, stops at its stops a while, waits at red and amber lights, and keeps its distance
// from the cars and the player ahead of it. Traffic and pedestrians keep clear of buses as they do of trams (rail-traffic.js
// railBodies), and the player's car is stopped by one (railHit). rail-cars.js draws them.
import { toLocal } from './area-tiles.js';
import { routeTo, ranRed } from './traffic.js';
import { pointAt } from './geom.js';

export const BUS = { cars: 1, len: 12, gap: 0, width: 2.55, height: 3.1, floor: 0.4, v: 11, every: 300, spacing: 250, wheels: true }; // (rail-cars.js draws it as a kind; spacing: the closest they bunch, for how many to draw)
const DWELL = 14, ACC = 1.1, BRAKE = 2.2, LINES = 10; // s at a stop; m/s² away and to stop; the most lines run

// elements: the Overpass reply; region: { lat, lon } (area-tiles.js); half: the area's reach (m).
// → [{ ref, colour, stops: [[x, z], …] }]: each line's stops in the order it calls at them, the longest run of them
// inside the area (a stop and its platform, listed one after the other, count once).
export function busRoutes(elements, region, half) {
  const at = new Map();
  for (const e of elements) {
    if (e.type === 'node' && Number.isFinite(e.lat)) at.set('n' + e.id, e);
    else if (e.type === 'way' && e.geometry?.length) at.set('w' + e.id, { lat: e.geometry.reduce((s, p) => s + p.lat, 0) / e.geometry.length, lon: e.geometry.reduce((s, p) => s + p.lon, 0) / e.geometry.length });
  }
  const out = [], seen = new Set();
  for (const r of elements) {
    if (r.type !== 'relation' || r.tags?.route !== 'bus') continue;
    let run = [], best = [];
    for (const m of r.members || []) {
      if (!/^(stop|platform)/.test(m.role || '')) continue;
      const p = at.get(m.type[0] + m.ref); if (!p) continue;
      const { x, z } = toLocal(region, p.lat, p.lon), last = run.at(-1);
      if (Math.max(Math.abs(x), Math.abs(z)) > half - 20) { run = []; continue; }
      if (last && Math.hypot(x - last[0], z - last[1]) < 40) continue; // (its platform, after the stop)
      run.push([x, z]); if (run.length > best.length) best = run;
    }
    const sig = best.map(p => p.map(Math.round).join(',')).join(' ');
    if (best.length < 2 || seen.has(sig)) continue;
    seen.add(sig); out.push({ ref: r.tags.ref ?? '', colour: /^#[0-9a-f]{6}$/i.test(r.tags.colour ?? '') ? r.tags.colour : null, stops: best });
  }
  return out;
}

// routes: busRoutes(); graph: traffic.js laneGraph(). → [{ ref, colour, g, cum, L, stops: [m along], seed }]: the way by
// road from stop to stop (a leg that can't be driven ends the line there, and the rest starts a new one), the longest lines first.
export function busLines(routes, graph, most = LINES) {
  const lines = [];
  for (const r of routes) {
    let g = [], cum = [0], stops = [];
    const close = () => { if (stops.length > 1) lines.push({ ref: r.ref, colour: r.colour, g, cum, L: cum.at(-1), stops }); g = []; cum = [0]; stops = []; };
    for (let i = 1; i < r.stops.length; i++) {
      const [ax, az] = r.stops[i - 1], [bx, bz] = r.stops[i], from = g.length > 1 ? g.at(-1) : [ax, az];
      const h = g.length > 1 ? Math.atan2(-(g.at(-1)[1] - g.at(-2)[1]), g.at(-1)[0] - g.at(-2)[0]) : Math.atan2(-(bz - az), bx - ax);
      const leg = routeTo(graph, from[0], from[1], h, bx, bz, { turnRound: 400 });
      if (!leg || leg.len < 20) { close(); continue; }
      if (!g.length) { g = leg.pts.slice(); cum = leg.cum.slice(); stops = [0]; }
      else { const base = cum.at(-1); for (let j = 1; j < leg.pts.length; j++) { g.push(leg.pts[j]); cum.push(base + leg.cum[j]); } }
      stops.push(cum.at(-1));
    }
    close();
  }
  lines.sort((a, b) => b.L - a.L).splice(most);
  lines.forEach((l, i) => { l.seed = ((i * 0.618034) % 1); l.kind = 'bus'; l.every = BUS.every; });
  return lines;
}

const poseAt = (ln, s) => { // the bus with its nose s m along: its middle and heading
  const a = pointAt(ln.g, ln.cum, Math.min(s, ln.L)), b = pointAt(ln.g, ln.cum, Math.max(0, s - BUS.len));
  return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, h: Math.atan2(-(a[1] - b[1]), a[0] - b[0]) };
};

// lines: busLines(); seen(x, z): on screen (no bus appears there). → { buses, step(dt, player, cars, signals) }
// buses: [{ id, kind: 'bus', line, x, z, h, v, len, width, s, wait }], shaped like rail-traffic.js cars.
export function createBuses(lines, { seen = () => false, every = BUS.every } = {}) {
  const buses = [], next = lines.map(l => l.seed * every); let ids = 0, t = 0;
  const place = (ln, li, s) => { const b = { id: 'bus' + ids++, kind: 'bus', line: li, s, v: 0, wait: 0, stop: ln.stops.findIndex(d => d >= s - 0.5), len: BUS.len, width: BUS.width, ...poseAt(ln, s) }; buses.push(b); return b; };
  lines.forEach((ln, li) => { for (let s = BUS.len + (ln.seed * 600) % 600; s < ln.L - 20; s += 600) place(ln, li, s); }); // (buses on the way already, about 600 m apart)
  function step(dt, player, cars = [], signals = []) {
    t += dt;
    lines.forEach((ln, li) => { // the next departure, once its first stop is out of sight and clear
      if (t < next[li]) return;
      const [x, z] = ln.g[0];
      if (!seen(x, z) && !buses.some(b => b.line === li && b.s < BUS.len * 2.5)) { place(ln, li, BUS.len); next[li] = t + every; }
    });
    for (let i = buses.length - 1; i >= 0; i--) {
      const b = buses[i], ln = lines[b.line];
      if (b.wait > 0) { b.wait -= dt; b.v = 0; continue; }
      if (b.stop >= ln.stops.length || b.stop < 0) { if (!seen(b.x, b.z)) buses.splice(i, 1); continue; } // (the end of the line: out of service once nobody sees it go)
      let room = ln.stops[b.stop] - b.s; // how far it may go: to its next stop
      if (room < 0.4) { b.wait = DWELL; b.stop++; b.v = 0; continue; }
      for (let d = 0; d < 40; d += 2) { // a red or amber light on the way: stop at its line (amber only if it can)
        const a = pointAt(ln.g, ln.cum, b.s + d), c = pointAt(ln.g, ln.cum, b.s + d + 2);
        const sig = ranRed(signals, a[0], a[1], c[0], c[1], st => st === 'red' || (st === 'amber' && b.v * b.v / (2 * BRAKE) < d + 1));
        if (sig) { room = Math.min(room, d - 1); break; }
      }
      const fx = Math.cos(b.h), fz = -Math.sin(b.h), nose = [b.x + fx * BUS.len / 2, b.z + fz * BUS.len / 2];
      for (const o of player ? cars.concat([player]) : cars) { // whatever is in its lane ahead
        const dx = o.x - nose[0], dz = o.z - nose[1], along = dx * fx + dz * fz;
        if (along < -1 || along > 30 || Math.abs(dz * fx - dx * fz) > 1.7) continue;
        if (o !== player && Math.cos(o.h - b.h) < 0.4) continue; // (a car across its way: it's the car that gives way)
        room = Math.min(room, along - 2.3 - 2.5);
      }
      const want = Math.min(BUS.v, Math.sqrt(2 * BRAKE * Math.max(0, room)));
      b.v = want > b.v ? Math.min(want, b.v + ACC * dt) : want;
      b.s += b.v * dt;
      Object.assign(b, poseAt(ln, b.s));
    }
  }
  return { buses, step };
}
