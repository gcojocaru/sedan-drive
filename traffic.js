// Traffic on the real map. laneGraph() turns the prepared roads (road-layout.js) into lanes that meet at nodes, and
// puts traffic lights on the junctions that have them; createTraffic() runs cars along the lanes around the player.
// Cars keep their lane, slow for bends, keep their distance from whatever is ahead in their path (another car or the
// player), stop at red lights and take junctions in turn: a car enters only when no car already in the junction, or
// waiting there longer, has a path that crosses its own, and when there is room for it beyond. Pure: no three.js, no
// DOM, so it runs in the Node tests.
import { nodeKey, signalled } from './road-layout.js';
import { offsetLine, cumLen, trimLine, rankFade } from './geom.js';
import { tagSpeed, signRules } from './traffic-signs.js';
export { ranRed, ranStop, HALT } from './traffic-signs.js';
const speedOf = (r, dir) => tagSpeed(r, dir) ?? SPEED[r.type];

// m/s by highway type when maxspeed isn't tagged; service roads, busways and raceways get no traffic
const SPEED = { motorway: 30, trunk: 22, primary: 14, secondary: 14, tertiary: 13, unclassified: 11, residential: 9, living_street: 5, road: 9, motorway_link: 17, trunk_link: 14, primary_link: 12, secondary_link: 11, tertiary_link: 11 };
const BARRED = /^(no|private|agricultural|forestry|emergency|military)$/;
const LAT = 2.6, BRAKE = 3.2, AHEAD = 120, R = 1.85, LEN = 2.2; // bend acceleration, easy braking (m/s²), route planned ahead, path clearance, half length (m)
const CIRCLES = [-1.45, 0, 1.45]; // a car's body as three circles along its axis
// [label, m of lane per car, most cars]
export const LEVELS = [['Off', 0, 0], ['Light', 170, 30], ['Normal', 95, 60], ['Heavy', 55, 100]];
const GREEN = 18, AMBER = 3, CLEAR = 2, PHASE = GREEN + AMBER + CLEAR; // traffic light timing (s); CLEAR: all red
const WALK_PACE = 1.25; // m/s: the walk phase gives the slowest walkers this pace over the widest crossing, plus 6 s to set off

const unit = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0];

const yields = p => !p.from.signal && !!p.from.sign; // a turn whose way in has a stop or give-way line (and no light)
const GAP = 4.5; // s: the gap in the main road's traffic a car that gives way waits for

// sharp vertices get a curve of up to r m radius, so cars turn instead of snapping round
function rounded(g, r = 7) {
  if (g.length < 3) return g;
  const out = [g[0]];
  for (let i = 1; i < g.length - 1; i++) {
    const a = g[i - 1], b = g[i], c = g[i + 1], u = unit(a, b), w = unit(b, c), ang = Math.acos(Math.max(-1, Math.min(1, dot(u, w))));
    if (ang < 0.12) { out.push(b); continue; }
    const t = Math.min(r * Math.tan(ang / 2), Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.45, Math.hypot(c[0] - b[0], c[1] - b[1]) * 0.45);
    const p = [b[0] - u[0] * t, b[1] - u[1] * t], q = [b[0] + w[0] * t, b[1] + w[1] * t];
    for (let k = 0; k <= 4; k++) { const s = k / 4, m = 1 - s; out.push([m * m * p[0] + 2 * m * s * b[0] + s * s * q[0], m * m * p[1] + 2 * m * s * b[1] + s * s * q[1]]); }
  }
  out.push(g.at(-1));
  return out;
}

// a piece of road a car follows: its points, distance along it, and the speed it can take at each point
function track(pts, lim, floor) {
  const cum = cumLen(pts), cap = pts.map(() => lim);
  for (let i = 1; i < pts.length - 1; i++) {
    const u = unit(pts[i - 1], pts[i]), w = unit(pts[i], pts[i + 1]), ang = Math.abs(Math.atan2(cross(u, w), dot(u, w)));
    if (ang > 0.02) cap[i] = Math.min(lim, Math.max(floor, Math.sqrt(LAT * Math.min(cum[i] - cum[i - 1], cum[i + 1] - cum[i]) / ang)));
  }
  return { pts, cum, cap, len: cum.at(-1), lim };
}

// Lanes of the roads that take traffic, split where roads meet. An edge is one direction of travel between two
// nodes, with one lane piece per lane (k = 0 is the kerbside lane), cut back clear of the junctions at both ends.
// junctions: prepareRoads().junctions, whose arm.clear says how far a road's markings stay out of a junction.
// signals: mapped traffic_signals points, [x, z] ([] puts lights where main roads cross; null: no lights).
// lines: road-signs.js roadRules().lines, the stop and give-way lines (graph.stops: the stop lines, for ranStop()).
export function laneGraph(roads, junctions, half = Infinity, signals = null, lines = []) {
  const use = roads.filter(r => SPEED[r.type] && r.t.area !== 'yes' && !BARRED.test(r.t.motorcar || r.t.motor_vehicle || r.t.vehicle || r.t.access || '') && (r.lanes.one || r.lanes.total > 1 || r.lanes.edge >= 2.3)); // a two-way road needs room for two cars to pass
  const uses = new Map(), clear = new Map(), nodes = new Map(), edges = [], armBack = new Map();
  for (const r of use) r.g.forEach((p, i) => { const k = nodeKey(r, i); uses.set(k, (uses.get(k) || 0) + 1); });
  for (const arms of junctions) for (const a of arms) { if (!clear.has(a.road)) clear.set(a.road, new Map()); clear.get(a.road).set(a.i * 2 + (a.direction > 0), a.clear); }
  const node = (r, i) => {
    const k = nodeKey(r, i), p = r.g[i];
    if (!nodes.has(k)) nodes.set(k, { id: nodes.size, p, arms: [], ins: [], outs: [], holders: new Map(), queue: new Map(), inside: Math.abs(p[0]) < half && Math.abs(p[1]) < half });
    return nodes.get(k);
  };
  for (const r of use) {
    const L = r.lanes, nF = L.one ? L.total : Math.max(1, L.forward), nB = L.one ? L.total : Math.max(1, L.backward);
    const w = L.one || nF + nB <= L.total ? L.width : 2 * L.edge / (nF + nB);
    for (let i0 = 0, i = 1; i < r.g.length; i++) {
      if (i < r.g.length - 1 && uses.get(nodeKey(r, i)) < 2) continue;
      const A = node(r, i0), B = node(r, i), g = r.g.slice(i0, i + 1), pair = [];
      A.arms.push({ r, u: unit(g[0], g[1]) }); B.arms.push({ r, u: unit(g.at(-1), g.at(-2)) }); // the way each road leaves the node
      for (const dir of [1, -1]) {
        if (L.one && L.one !== dir) continue;
        const e = { id: edges.length, r, g: dir > 0 ? g : g.slice().reverse(), from: dir > 0 ? A : B, to: dir > 0 ? B : A, ends: dir > 0 ? [i0, 1, i, -1] : [i, -1, i0, 1], side: L.side, speed: speedOf(r, dir),
          offs: Array.from({ length: dir > 0 ? nF : nB }, (_, k) => dir * (L.shift || 0) + L.side * (L.edge - w * (k + 0.5))) }; // right of travel, kerbside first (shift: kerb-parking.js)
        e.from.outs.push(e); e.to.ins.push(e); edges.push(e); pair.push(e);
      }
      if (pair.length === 2) { pair[0].twin = pair[1]; pair[1].twin = pair[0]; }
      i0 = i;
    }
  }
  const grid = new Map(), G = 30, cell = (i, j) => i * 65536 + j;
  for (const n of nodes.values()) if ((n.junction = n.arms.length > 2)) { const k = cell(Math.floor(n.p[0] / G), Math.floor(n.p[1] / G)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(n); }
  for (const n of nodes.values()) if (n.junction) { // junctions mapped as several nodes close together are claimed against each other too
    const i = Math.floor(n.p[0] / G), j = Math.floor(n.p[1] / G); n.near = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const m of grid.get(cell(i + a, j + b)) || []) if (Math.hypot(m.p[0] - n.p[0], m.p[1] - n.p[1]) < G) n.near.push(m);
  }
  const back = (n, r, i, d, u) => { // how far a lane leaving node n along u stops short of it
    if (n.arms.length < 2) return 0;
    if (!n.junction) { // one road running on into the next: room for the bend between them
      const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, dot(n.arms[0].u, n.arms[1].u))));
      return Math.min(14, 1.5 + Math.max(n.arms[0].r.hw, n.arms[1].r.hw) * Math.tan(Math.min(1.3, bend / 2)));
    }
    // clear of every other road there: along u, this road's near edge only clears road o's after (hw_o + hw cos θ) / sin θ
    let b = (clear.get(r)?.get(i * 2 + (d > 0)) || 0) + 1;
    for (const o of n.arms) if (o.r !== r) { const sn = Math.abs(cross(u, o.u)), cs = dot(u, o.u); if (sn > 0.17 || cs > 0) b = Math.max(b, (o.r.hw + r.hw * cs) / Math.max(sn, 0.04) + 0.8); } // roads forking almost side by side: as far as it goes
    b = Math.min(25, b);
    if (!armBack.has(r)) armBack.set(r, new Map());
    armBack.get(r).set(i * 2 + (d > 0), b);
    return b + (r.walk ? 3 : 0); // a street with sidewalks keeps room for the crosswalk in front of its stop line
  };
  for (const e of edges) {
    e.dirA = unit(e.g[0], e.g[1]); e.dirB = unit(e.g.at(-2), e.g.at(-1)); e.mid = e.g[e.g.length >> 1]; e.len = cumLen(e.g).at(-1);
    const [i0, d0, i1, d1] = e.ends, a0 = back(e.from, e.r, i0, d0, e.dirA), b0 = back(e.to, e.r, i1, d1, [-e.dirB[0], -e.dirB[1]]);
    e.lanes = e.offs.map((off, k) => {
      const line = offsetLine(e.g, off), L = cumLen(line).at(-1); let a = a0, b = b0;
      if (a + b > L - 1) { const f = Math.max(0, L - 1) / (a + b || 1); a *= f; b *= f; }
      return Object.assign(track(rounded(trimLine(line, a, b)), e.speed, 3), { edge: e, k, node: null });
    });
  }
  const list = [...nodes.values()];
  // armBack(r, i, d): how far the junction at road r's vertex i, along its arm d (±1), reaches along it; past that,
  // a street with sidewalks has its crosswalk (pedestrians.js), and 3 m further its stop line
  const lights = trafficLights(list, signals);
  return { nodes: list, edges, half, signals: lights, stops: signRules(edges, lines), armBack: (r, i, d) => armBack.get(r)?.get(i * 2 + (d > 0)) ?? null };
}

// Traffic lights. Junction nodes with a mapped signal within 30 m (or, with none mapped, where main roads cross) are
// controlled; nodes linked by a short edge share a controller. Each road coming in gets a light, in one of two phases
// by its direction (the widest road's axis first), and a signal head at the kerb where its cars stop: [{ e, x, z, h }].
// Where any road there has sidewalks, the phases are followed by a walk phase: every light red while people cross
// (`walk` on each head: seconds of it left; `junction`: where the controller's junctions are).
function trafficLights(nodes, signals) {
  if (!signals) return [];
  const on = signalled(nodes.filter(n => n.junction), signals);
  const heads = [], ctrls = new Map();
  for (const n of on) {
    if (ctrls.has(n)) continue;
    const ctrl = { nodes: new Set(), offset: (ctrls.size * 17.3) % (2 * PHASE) }; // lights out of step with each other
    for (const stack = [n]; stack.length;) {
      const m = stack.pop(); if (ctrls.has(m)) continue;
      ctrls.set(m, ctrl); ctrl.nodes.add(m);
      for (const e of m.outs.concat(m.ins)) { const o = e.from === m ? e.to : e.from; if (on.has(o) && e.len < 40) stack.push(o); }
    }
    const ins = [...ctrl.nodes].flatMap(m => m.ins.filter(e => !ctrl.nodes.has(e.from) && e.lanes.length));
    if (!ins.length) continue;
    const all = [...ctrl.nodes].flatMap(m => m.ins.concat(m.outs)), wide = Math.max(...all.map(e => e.r.hw));
    ctrl.walk = all.some(e => e.r.walk) ? Math.round(6 + 2 * (wide + 1.1) / WALK_PACE) : 0; // (1.1: kerb to the middle of the sidewalk)
    const junction = [...ctrl.nodes].map(m => m.p);
    const axis = ins.reduce((a, b) => b.r.hw > a.r.hw ? b : a).dirB;
    for (const e of ins) {
      e.signal = { ctrl, phase: Math.abs(cross(axis, e.dirB)) > 0.7 ? 1 : 0 };
      const L = e.lanes[0], P = L.pts.at(-1), u = L.len > 0.5 ? unit(L.pts.at(-2), P) : e.dirB, o = e.side * (e.r.hw + 0.6) - e.offs[0]; // from the kerbside lane to the kerb
      // the stop line across this road's lanes in: its middle (cx, cz), the way in (ux, uz) and half its width
      const ends = e.lanes.map(l => l.pts.at(-1)), cx = ends.reduce((a, p) => a + p[0], 0) / ends.length, cz = ends.reduce((a, p) => a + p[1], 0) / ends.length;
      const half = Math.max(...ends.map(p => Math.abs((p[0] - cx) * -u[1] + (p[1] - cz) * u[0]))) + 1.9;
      heads.push({ e, x: P[0] - u[1] * o, z: P[1] + u[0] * o, h: Math.atan2(u[1], -u[0]), state: 'red', walk: 0, junction, cx, cz, ux: u[0], uz: u[1], half }); // facing the cars coming in
    }
    ctrl.phases = [...new Set(ins.map(e => e.signal.phase))].sort();
  }
  return heads;
}

// The colour of light `signal` (an edge's { ctrl, phase }) at time t (s): its phase gets green, then amber, then all
// stand at red a moment before the next phase's green, and after the last phase, through the walk phase.
const cycleAt = (ctrl, t) => { const n = ctrl.phases.length, len = n * PHASE + (ctrl.walk || 0); return [((t + ctrl.offset) % len + len) % len, n * PHASE, len]; };
// The lights traffic shows in a wet road around (x, z), the n nearest, as [x, y, z, strength, r, g, b]: a car's headlights
// (white) where it faces (x, z), else its tail lights (red, dim unless it brakes); a signal's lamp in its colour where it
// faces (x, z). Strength grows the more squarely a light faces (x, z). height(x, z): the ground.
const SIGNAL_LAMP = { red: [3.3, 1, 0.12, 0.05], amber: [3.02, 1, 0.55, 0.08], green: [2.74, 0.15, 1, 0.45] }; // [height (m), r, g, b]
export function roadLights(cars, signals, x, z, n, height = () => 0) {
  const out = [], facing = (px, pz, h) => { const fx = Math.cos(h), fz = -Math.sin(h); return [fx, fz, ((x - px) * fx + (z - pz) * fz) / (Math.hypot(x - px, z - pz) || 1)]; };
  for (const c of cars) {
    const [fx, fz, f] = facing(c.x, c.z, c.h), y = height(c.x, c.z), k = f > 0 ? LEN : -LEN;
    out.push(f > 0 ? [c.x + fx * k, y + 0.7, c.z + fz * k, f, 1, 0.92, 0.8] : [c.x + fx * k, y + 0.85, c.z + fz * k, -f * (c.braking ? 1 : 0.35), 1, 0.08, 0.04]);
  }
  for (const s of signals) {
    const [, , f] = facing(s.x, s.z, s.h), [hy, r, g, b] = SIGNAL_LAMP[s.state] || SIGNAL_LAMP.red;
    if (f > 0) out.push([s.x, height(s.x, s.z) + hy, s.z, f * 0.8, r, g, b]);
  }
  const d = l => (l[0] - x) ** 2 + (l[2] - z) ** 2;
  return out.sort((a, b) => d(a) - d(b)).slice(0, n);
}

// The pools of light traffic's headlights throw on the road at night, for the n cars nearest (x, z) within POOL_REACH:
// [x, y, z, heading, strength]. Strength fades a car out before the next nearer one takes its slot (rankFade), so no pool
// pops on or off. level(car): the height it drives at, so a car on a bridge lights its deck, not the street under it.
export const POOL_REACH = 90;
export function headPools(cars, x, z, n, level = () => 0) {
  const near = [];
  for (const c of cars) { const d = Math.hypot(c.x - x, c.z - z); if (d < POOL_REACH) near.push([d, c]); }
  near.sort((a, b) => a[0] - b[0]);
  const w = rankFade(near.slice(0, n + 1).map(([d]) => d), n);
  return w.map((k, i) => { const c = near[i][1]; return [c.x, level(c), c.z, c.h, k * (1 - Math.max(0, near[i][0] - 0.7 * POOL_REACH) / (0.3 * POOL_REACH))]; });
}

export function lightAt(signal, t) {
  const { ctrl, phase } = signal, [at, cars] = cycleAt(ctrl, t);
  if (at >= cars) return 'red'; // people are crossing
  const i = Math.floor(at / PHASE), s = at - i * PHASE;
  return ctrl.phases[i] !== phase ? 'red' : s < GREEN ? 'green' : s < GREEN + AMBER ? 'amber' : 'red';
}
// Seconds left of the walk phase at controller ctrl at time t (0 while cars have the junction)
export function walkLeft(ctrl, t) { const [at, cars, len] = cycleAt(ctrl, t); return at >= cars ? len - at : 0; }

// The curve from lane k of E into lane kF of F (a U-turn when F is E's twin). Made once and kept on E.
let turnIds = 0;
function turn(E, k, F, kF) {
  const key = k + ':' + F.id + ':' + kF; E.turns ||= new Map();
  if (E.turns.has(key)) return E.turns.get(key);
  const a = E.lanes[k], b = F.lanes[kF], P = a.pts.at(-1), Q = b.pts[0];
  const u = a.len > 0.5 ? unit(a.pts.at(-2), P) : E.dirB, w = b.len > 0.5 ? unit(Q, b.pts[1]) : F.dirA;
  const dist = Math.hypot(Q[0] - P[0], Q[1] - P[1]), c = Math.max(0.6, dist * (dot(u, w) < -0.7 ? 1.1 : 0.42)), pts = [P];
  if (dist > 0.05) {
    const A = [P[0] + u[0] * c, P[1] + u[1] * c], B = [Q[0] - w[0] * c, Q[1] - w[1] * c], n = Math.max(3, Math.min(48, Math.ceil((2 * c + dist) / 1.0))); // about a metre apart
    for (let i = 1; i < n; i++) { const t = i / n, m = 1 - t; pts.push([0, 1].map(j => m * m * m * P[j] + 3 * m * m * t * A[j] + 3 * m * t * t * B[j] + t * t * t * Q[j])); }
  }
  pts.push(Q);
  const p = Object.assign(track(pts, Math.min(E.speed, F.speed), 2.5), { id: turnIds++, from: E, k, to: F, kF, node: E.to.junction ? E.to : null, compat: new Map() });
  E.turns.set(key, p);
  return p;
}

// The point of lane piece L ({ pts, cum }, also a route) nearest (px, pz): how far it is, how far along L, and L's direction there
export function nearestOn(L, px, pz) {
  let best = { d: Infinity, along: 0, u: [1, 0] };
  for (let i = 1; i < L.pts.length; i++) {
    const [ax, az] = L.pts[i - 1], dx = L.pts[i][0] - ax, dz = L.pts[i][1] - az, l2 = dx * dx + dz * dz; if (!l2) continue;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)), d = Math.hypot(ax + t * dx - px, az + t * dz - pz);
    if (d < best.d) { const l = Math.sqrt(l2); best = { d, along: L.cum[i - 1] + t * l, u: [dx / l, dz / l] }; }
  }
  return best;
}

// The way by road from a car at (x, z) facing h (heading as in drive-core.js: 0 = +x) to a stop at (tx, tz): along the
// kerbside lanes the way traffic drives them, through the junction curves, with no U-turn but at a dead end and never
// out of the area (Dijkstra over the edges). Facing the wrong way, turning round counts as `turnRound` m extra.
// → { pts: [[x, z], …] from the car to the stop, cum (m along it at each point), len (m) }, or null when no lane passes
// within `reach` m of either end.
export function routeTo(graph, x, z, h, tx, tz, { reach = 15, turnRound = 60 } = {}) {
  const { edges, half } = graph, lane = E => E.lanes[0];
  const inside = E => E.lanes.length > 0 && (E.inArea ??= lane(E).pts.every(p => Math.abs(p[0]) < half && Math.abs(p[1]) < half));
  const near = (px, pz) => edges.filter(inside).map(E => ({ E, ...nearestOn(lane(E), px, pz) })).filter(c => c.d < reach);
  const starts = near(x, z), goals = new Map(near(tx, tz).map(c => [c.E, c.along]));
  if (!starts.length || !goals.size) return null;
  const onward = E => { const all = E.to.outs.filter(F => F !== E.twin && inside(F)); return all.length ? all : E.twin && inside(E.twin) ? [E.twin] : []; };
  const gap = (E, F) => 1.2 * Math.hypot(lane(F).pts[0][0] - lane(E).pts.at(-1)[0], lane(F).pts[0][1] - lane(E).pts.at(-1)[1]);
  const best = new Map(), by = new Map(), heap = []; // best: cost to reach an edge's start; by: the edge before it, or the start
  const push = e => { heap.push(e); for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p].c <= heap[i].c) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l].c < heap[m].c) m = l; if (r < heap.length && heap[r].c < heap[m].c) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const enter = (F, c, from) => { if (c < (best.get(F) ?? Infinity)) { best.set(F, c); by.set(F, from); push({ c, E: F }); } };
  for (const s of starts) { // from the car: along its edge (the stop may be ahead on it), then on from the edge's end
    const extra = s.u[0] * Math.cos(h) - s.u[1] * Math.sin(h) < 0 ? turnRound : 0, ahead = goals.get(s.E);
    if (ahead >= s.along) push({ c: ahead - s.along + extra, E: s.E, done: { start: s, direct: true } });
    for (const F of onward(s.E)) enter(F, lane(s.E).len - s.along + extra + gap(s.E, F), { start: s });
  }
  let end = null;
  while (heap.length && !end) {
    const e = pop();
    if (e.done) { end = e; break; }
    if (e.c > best.get(e.E)) continue;
    if (goals.has(e.E)) push({ c: e.c + goals.get(e.E), E: e.E, done: by.get(e.E) });
    for (const F of onward(e.E)) enter(F, e.c + lane(e.E).len + gap(e.E, F), { E: e.E });
  }
  if (!end) return null;
  const chain = [end.E]; let step = end.done; // the edges in order, walked back from the stop to the car's edge
  if (!step.direct) { while (step.E) { chain.unshift(step.E); step = by.get(step.E); } chain.unshift(step.start.E); }
  const pts = [], add = p => { const q = pts.at(-1); if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) pts.push(p); };
  chain.forEach((E, i) => {
    const L = lane(E), a = i ? 0 : step.start.along, b = i === chain.length - 1 ? goals.get(E) : L.len;
    if (i) for (const p of turn(chain[i - 1], 0, E, 0).pts) add(p);
    if (b - a > 0.1) for (const p of trimLine(L.pts, a, L.len - b)) add(p);
  });
  const cum = cumLen(pts);
  return pts.length > 1 ? { pts, cum, len: cum.at(-1) } : null;
}

// Do two car bodies [x, z, ux, uz] (facing ux, uz) touch? Separating axes, with a little room to spare.
function touch(a, b, hl = 2.3, hw = 0.95) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  if (dx * dx + dz * dz > 4 * (hl * hl + hw * hw)) return false;
  const r = (c, ax, az) => hl * Math.abs(c[2] * ax + c[3] * az) + hw * Math.abs(c[2] * az - c[3] * ax);
  for (const [ax, az] of [[a[2], a[3]], [-a[3], a[2]], [b[2], b[3]], [-b[3], b[2]]]) if (Math.abs(dx * ax + dz * az) > r(a, ax, az) + r(b, ax, az)) return false;
  return true;
}
// A car's body every metre through turn p, from its nose entering to its tail leaving.
function sweep(p) {
  if (p.sweep) return p.sweep;
  const u = p.len > 0.3 ? unit(p.pts[0], p.pts[1]) : p.from.dirB, w = p.len > 0.3 ? unit(p.pts.at(-2), p.pts.at(-1)) : p.to.dirA, P = p.pts[0], Q = p.pts.at(-1), out = [];
  for (let d = -LEN; d <= p.len + LEN; d += 1) {
    if (d < 0) out.push([P[0] + u[0] * d, P[1] + u[1] * d, u[0], u[1]]);
    else if (d > p.len) out.push([Q[0] + w[0] * (d - p.len), Q[1] + w[1] * (d - p.len), w[0], w[1]]);
    else { const [[x, z, , ux, uz]] = along([{ p, at: 0 }], d, d, 1), l = Math.hypot(ux, uz) || 1; out.push([x, z, ux / l, uz / l]); }
  }
  return p.sweep = out;
}
// Two turns through a junction can be driven at once unless cars on them could touch. Turns out of the same lane
// are fine (the cars follow each other); turns into the same lane are not.
function compatible(p, q) {
  if (p === q || (p.from === q.from && p.k === q.k)) return true;
  if (p.to === q.to && p.kF === q.kF) return false;
  let ok = p.compat.get(q.id);
  if (ok === undefined) {
    const B = sweep(q);
    ok = !sweep(p).some(a => B.some(b => touch(a, b)));
    p.compat.set(q.id, ok); q.compat.set(p.id, ok);
  }
  return ok;
}

// How far short of the end of lane L a car waits for its junction so that no other turn through it, and no car
// leaving it, comes within a car's width of its body (wide junctions at sharp angles swing turns past the waiting
// cars; a short turn can end where another starts). Worked out once per lane.
function waitBack(L) {
  if (L.wait !== undefined) return L.wait;
  const E = L.edge, end = L.pts.at(-1), u = L.len > 0.5 ? unit(L.pts.at(-2), end) : E.dirB, pts = [];
  for (const m of E.to.near || []) for (const B of m.outs) {
    for (const O of B.lanes) pts.push(...along([{ p: O, at: 0 }], 0, Math.min(6, O.len), 1)); // cars leaving the junction
    for (const A of m.ins) if (B !== A.twin) for (let k = 0; k < A.lanes.length; k++) for (let kB = 0; kB < B.lanes.length; kB++) if (A !== E || k !== L.k) pts.push(...turn(A, k, B, kB).pts);
  }
  const clear = f => pts.every(P => { // a body from f to f + 4.4 m back from the lane end
    const dx = P[0] - end[0], dz = P[1] - end[1], a = -(dx * u[0] + dz * u[1]), dl = Math.max(0, Math.abs(dx * u[1] - dz * u[0]) - 0.875);
    return dl >= 1.2 || Math.hypot(dl, a < f ? f - a : a > f + 4.4 ? a - f - 4.4 : 0) >= 1.2;
  });
  let f = 0; while (f < 15 && !clear(f)) f += 0.25;
  return L.wait = f;
}

// Points every `step` m from d0 to d1 along a route (clamped to it): [x, z, d, ux, uz].
function along(route, d0, d1, step) {
  const out = []; let i = 0, j = 1;
  for (let d = d0; d <= d1 + 1e-9; d += step) {
    while (i < route.length - 1 && route[i].at + route[i].p.len < d) { i++; j = 1; }
    const { p, at } = route[i], s = Math.max(0, Math.min(p.len, d - at));
    while (j < p.pts.length - 1 && p.cum[j] < s) j++;
    const A = p.pts[j - 1], B = p.pts[j], L = p.cum[j] - p.cum[j - 1] || 1e-9, t = Math.min(1, (s - p.cum[j - 1]) / L);
    out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, d, (B[0] - A[0]) / L, (B[1] - A[1]) / L]);
  }
  return out;
}

// The car of `cars` ({ x, z, h }) whose body covers (x, z), or null. (h: the heading of them all, if they carry none)
// Which way car c is about to turn at a junction, for its indicators: 1 right, -1 left, 0 on (from 30 m before the turn
// until it's through). A turn's way is how its curve ends against how it starts; a bend of under 20° doesn't count.
export function signalOf(c) {
  for (const { p, at } of c.route) {
    if (at - c.s > 30) break;
    if (!p.node || at + p.len < c.s || p.pts.length < 3) continue;
    if (p.signal === undefined) { const [ux, uz] = unit(p.pts[0], p.pts[1]), [wx, wz] = unit(p.pts.at(-2), p.pts.at(-1)), x = ux * wz - uz * wx; p.signal = Math.abs(x) > 0.34 ? Math.sign(x) : 0; }
    if (p.signal) return p.signal;
  }
  return 0;
}
export function carAt(cars, x, z, h) {
  for (const c of cars) {
    const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > 7) continue;
    const cs = Math.cos(h ?? c.h), sn = Math.sin(h ?? c.h);
    if (Math.abs(dx * cs - dz * sn) < 2.25 && Math.abs(dx * sn + dz * cs) < 0.9) return c;
  }
  return null;
}
// Cars around the player: cars[i] = { x, z, h, v, braking, paint, … } (heading as in drive-core.js: 0 = +x).
// step(dt, player, others) moves them; player = { x, z, h, v } (or null) is an obstacle they stop for, as are others
// (pedestrians, { x, z, h, v, r }; `hold`: a zebra held for people, stopped for only when it can be comfortably), and
// the player is where they live:
// cars more than `radius` + 70 m away go, and new ones start 150 m to `radius` away. seen(x, z) says whether a spot
// is on screen: cars appear only where they aren't (or far off), and a car stuck in a jam or at a dead end goes once
// it is out of sight. hit(x, z) is the car at that spot, if any.
export function createTraffic(graph, { rand = Math.random, max = Infinity, radius = 260, seen = () => false } = {}) {
  const { edges, half } = graph, cars = [];
  let time = 0, level = 0, target = 0, retune = 0, spawnT = 0, ids = 0;

  // where a car goes after E: mostly straight on, rarely out of the area or into a dead end, back only from a dead end
  const onward = F => F.to.outs.some(G => G !== F.twin && G.lanes.length);
  function choose(E) {
    const opts = E.to.outs.filter(F => F !== E.twin && F.lanes.length);
    if (!opts.length) return E.twin || null;
    const w = opts.map(F => (dot(E.dirB, F.dirA) > 0.7 ? 3 : 1) * (F.to.inside ? 1 : 0.25) * (onward(F) ? 1 : F.twin ? 0.2 : 0.02));
    let r = rand() * w.reduce((a, b) => a + b);
    for (let i = 0; i < opts.length; i++) if ((r -= w[i]) <= 0) return opts[i];
    return opts.at(-1);
  }
  // the lane to take on F: kerbside before a kerbside turn, the inner lane before turning across, else the driver's own
  const laneFor = (F, F2, pref) => { const n = F.lanes.length, t = F2 ? cross(F.dirB, F2.dirA) * F.side : 0; return n < 2 ? 0 : t > 0.35 ? 0 : t < -0.35 ? n - 1 : Math.min(pref, n - 1); };
  function extend(c) { // plan the route AHEAD m on: route = [{ p: piece, at: its start along the route }]
    for (let n = 0, last = c.route.at(-1); !c.dead && n < 40 && last.at + last.p.len - c.s < AHEAD; n++, last = c.route.at(-1)) {
      const E = last.p.edge, F = c.next; if (!F) { c.dead = true; break; }
      const F2 = choose(F), kF = laneFor(F, F2, c.pref), t = turn(E, last.p.k, F, kF), at = last.at + last.p.len;
      c.route.push({ p: t, at }, { p: F.lanes[kF], at: at + t.len });
      c.next = F2;
    }
  }
  function pose(c) {
    const [A, M, B] = along(c.route, c.s - 1.3, c.s + 1.3, 1.3);
    c.x = M[0]; c.z = M[1];
    if (Math.hypot(B[0] - A[0], B[1] - A[1]) > 0.2) c.h = Math.atan2(A[1] - B[1], B[0] - A[0]);
  }
  function add(e, k, s) {
    const L = e.lanes[k], c = { id: ids++, route: [{ p: L, at: 0 }], s, v: 0, x: 0, z: 0, h: 0, braking: false, low: !!e.r.tunnel, paint: Math.floor(rand() * 1e6), temper: 0.88 + rand() * 0.22, pref: Math.floor(rand() * 3), claimed: new Set(), still: 0, next: choose(e), dead: false };
    extend(c); pose(c); c.v = Math.min(L.lim * c.temper, 9) * 0.7;
    cars.push(c);
    return c;
  }
  function drop(c) {
    for (const e of c.claimed) e.p.node.holders.delete(c);
    for (const e of c.route) e.p.node?.queue.delete(c);
    cars.splice(cars.indexOf(c), 1);
  }
  function fill(x, z, r0, n) { // start up to n cars on lanes r0 to radius m from (x, z), 20 m clear of other cars
    const near = edges.filter(e => e.lanes.length && Math.hypot(e.mid[0] - x, e.mid[1] - z) < radius + e.len / 2);
    const total = near.reduce((t, e) => t + e.len * e.lanes.length, 0);
    for (let tries = 0; n > 0 && total > 0 && tries < n * 12; tries++) {
      let r = rand() * total, e = near[0];
      for (const f of near) if ((r -= f.len * f.lanes.length) <= 0) { e = f; break; }
      const k = Math.floor(rand() * e.lanes.length), L = e.lanes[k]; if (L.len < 6) continue;
      const s = 2 + rand() * (L.len - 4), [[px, pz]] = along([{ p: L, at: 0 }], s, s, 1), d = Math.hypot(px - x, pz - z);
      if (d < r0 || d > radius || Math.abs(px) > half - 5 || Math.abs(pz) > half - 5 || (r0 > 100 && d < 200 && seen(px, pz)) || cars.some(c => (c.x - px) ** 2 + (c.z - pz) ** 2 < 400)) continue;
      add(e, k, s); n--;
    }
  }
  function retarget(x, z) {
    const [, per, most] = LEVELS[level]; let len = 0;
    if (per) for (const e of edges) if (Math.hypot(e.mid[0] - x, e.mid[1] - z) < radius) len += e.len * e.lanes.length;
    target = per ? Math.min(most, max, Math.round(len / per)) : 0;
  }
  function setLevel(l, x, z) {
    level = l; retarget(x, z);
    const far = c => (c.x - x) ** 2 + (c.z - z) ** 2;
    cars.sort((a, b) => far(a) - far(b));
    while (cars.length > target) drop(cars.at(-1));
    if (!cars.length) fill(x, z, 25, target);
  }

  function drive(c, dt, bodies) {
    extend(c);
    const v = c.v, reach = 14 + v * v / (2 * BRAKE) + v;
    // limit(u, d): be at most u m/s in d m. vt is the speed to aim for; need is the braking it takes to keep every limit.
    let vt = Infinity, need = 0;
    const limit = (u, d) => { const t = Math.sqrt(u * u + 2 * BRAKE * Math.max(0, d)); if (t < vt) vt = t; if (d > 0 && v > t) need = Math.max(need, (v * v - u * u) / (2 * Math.max(d, 0.05))); };
    for (const { p, at } of c.route) { // the speed limit of each piece from its start, and slowing for bends
      if (at - c.s > reach) break;
      if (at + p.len < c.s) continue;
      const lim = p.edge ? p.lim * c.temper : p.lim;
      limit(lim, at - c.s);
      for (let i = 0; i < p.pts.length; i++) { const d = at + p.cum[i] - c.s; if (d > 0 && d < reach && p.cap[i] < lim) limit(p.cap[i], d - 1); }
    }
    const end = c.route.at(-1);
    if (c.dead) limit(0, end.at + end.p.len - c.s - 1);
    // a junction claimed on green whose light has changed since: the claim (and any after it) goes back if it can
    // still stop comfortably, and it waits for green like the others
    for (const e of [...c.claimed]) {
      const sig = e.p.from.signal; if (!sig || !c.claimed.has(e) || e.at - c.s < LEN) continue;
      const light = lightAt(sig, time), toStop = e.at - 2.5 - waitBack(e.p.from.lanes[e.p.k]) - c.s;
      if (light !== 'green' && toStop > v * v / (2 * (light === 'red' ? 6 : 3.5)) - 0.5) for (const f of [...c.claimed]) if (f.at >= e.at) { f.p.node.holders.delete(c); c.claimed.delete(f); }
    }
    // the next junction whose turn isn't claimed yet, taken together with any after it that a car can't wait before
    // without its tail still in the one behind
    let group = null;
    const gi = c.route.findIndex(e => e.p.node && !c.claimed.has(e) && e.at + e.p.len > c.s - LEN);
    if (gi >= 0 && c.route[gi].at - c.s < reach + 6) {
      group = [c.route[gi]];
      for (let i = gi + 1, space = 0; i < c.route.length && group.length < 8; i++) {
        const e = c.route[i];
        if (!e.p.node) { space += e.p.len; continue; }
        if (space - waitBack(c.route[i - 1].p) >= 2 * LEN + 0.6) break;
        group.push(e); space = 0;
      }
    }
    const gEnd = group ? group.at(-1).at + group.at(-1).p.len : 0, range = Math.max(reach, group ? gEnd - c.s + 8 : 0);
    // the nearest body in the path ahead: the gap to it (m, bumper to bumper for a car in line) and its speed along the path
    const S = along(c.route, c.s + 1.5, c.s + range, 1);
    let gap = Infinity, lead = 0, ahead = null;
    for (const b of bodies) {
      if (b === c || Math.abs(b.x - c.x) > range + 4 || Math.abs(b.z - c.z) > range + 4) continue;
      // a car is three circles along its length; a body with a radius r (a pedestrian) is one
      const fx = Math.cos(b.h), fz = -Math.sin(b.h), circles = b.r ? [0] : CIRCLES, near = b.r ? 0.95 + b.r : R, inset = b.r ?? 0.75;
      for (const [x, z, d, ux, uz] of S) {
        if (d - c.s - near - LEN - inset >= gap) break;
        let hit = false;
        for (const o of circles) {
          const cx = b.x + fx * o, cz = b.z + fz * o;
          if ((x - cx) ** 2 + (z - cz) ** 2 >= near * near) continue;
          const g = d - c.s + (cx - x) * ux + (cz - z) * uz - LEN - inset; // a car's circle's centre is 0.75 m inside its bumper
          if (b.hold && v > 1 && g < v * v / 9) { hit = true; continue; } // (a zebra it can't stop for at 4.5 m/s²: on through)
          if (g < gap) { gap = g; lead = Math.max(0, b.v * (fx * ux + fz * uz)); ahead = b; }
          hit = true;
        }
        if (hit) break;
      }
    }
    c.ahead = ahead;
    const hold = group ? waitBack(group[0].p.from.lanes[group[0].p.k]) : 0;
    let wait = !!group;
    // a light on the way in: stop at red, and at amber if it can do so comfortably; wait for green, not for its turn
    const light = group?.[0].p.from.signal ? lightAt(group[0].p.from.signal, time) : 'green', toStop = group ? group[0].at - 2.5 - hold - c.s : 0;
    c.atLight = light !== 'green' && toStop > v * v / (2 * (light === 'red' ? 6 : 3.5)) - 0.5;
    // a stop sign: first in line, it comes to a halt at the line for a moment before it may take its turn
    const front = group && gap > group[0].at - c.s - LEN - 1 - hold, gives = group && yields(group[0].p);
    const halting = gives && group[0].p.from.sign === 'stop' && c.halted !== group[0] && c.s < group[0].at - 1.5;
    if (halting) { c.haltT = front && toStop < 1.5 && v < 0.3 ? (c.haltT || 0) + dt : 0; if (c.haltT > 0.6) c.halted = group[0]; }
    if (c.atLight || halting) for (const { p } of group) p.node.queue.delete(c);
    else if (front) { // first in line: may it go?
      // room for the whole car beyond (before a dead end too), or a car ahead going the same way through all of it, moving freely
      const first = group[0], since = n => n.queue.get(c)?.t ?? time;
      const room = (gap > gEnd - c.s + 3.7 || (lead > 3 && gap > 6 && group.every(({ p }) => p.node.holders.get(ahead)?.to === p.to))) && (!c.dead || end.at + end.p.len - gEnd > 2 * LEN + 1);
      const ready = room || lead > 0.5; // or it soon will be: the car ahead is moving
      const ok = room && !(gives && coming(c, group)) && group.every(({ p }) => {
        const n = p.node, t = since(n);
        // (a car held up by this one is never in its way)
        for (const m of n.near) for (const [h, q] of m.holders) if (h !== c && h.ahead !== c && !compatible(p, q)) return false;
        // first come, first served among cars on the same footing (both giving way or neither) that could go; one that
        // can't yet keeps its place from 4 s (so a stream of cars can't starve another approach) to 20 s (so no circle
        // of cars waiting on each other lasts). Giving way, the main road's cars go first and don't wait for it.
        for (const [o, q] of n.queue) if (o !== c && o.ahead !== c && !compatible(p, q.p)) {
          const theirs = yields(q.p), keeps = q.ready || time - q.t < 20;
          if (gives === theirs ? q.t < t && (q.ready || (time - q.t > 4 && time - q.t < 20)) : gives && keeps) return false;
        }
        return true;
      });
      if (ok || c.s > first.at - 1.5) { for (const e of group) { e.p.node.holders.set(c, e.p); e.p.node.queue.delete(c); c.claimed.add(e); } wait = false; } // granted, or already nosing in
      else for (const { p } of group) { const q = p.node.queue.get(c); if (q) q.ready = ready; else p.node.queue.set(c, { t: time, p, ready }); } // waiting its turn
    }
    if (wait) { // until it may go: stop short of the junction, but clear of the one behind
      const lane = c.route[c.route.indexOf(group[0]) - 1];
      limit(0, Math.max(group[0].at - 2.5 - hold, lane ? lane.at + LEN + 0.3 : -Infinity) - c.s);
    }
    if (gap < Infinity) { limit(lead, gap - 2); limit(lead * Math.min(1, Math.max(0, gap - 0.5) / 1.5) + Math.max(0, gap - 2) / 1.1, 0); } // 2 m behind, and dropping back when closer
    const a = v < vt ? Math.min(1.8, (vt - v) * 1.2 + 0.2) : -Math.min(9, Math.max(need, (v - vt) * 3));
    c.v = v < vt ? Math.min(vt, v + a * dt) : Math.max(0, v + a * dt);
    c.braking = a < -1.2 || (c.v < 0.3 && vt < 0.5); c.brake = Math.max(0, -a); // (m/s², for the screech of a hard stop)
  }
  // a car on a way with priority that reaches one of these junctions within GAP s, on a turn crossing one of group's
  function coming(c, group) {
    const at = new Set(group.flatMap(({ p }) => p.node.near));
    for (const o of cars) {
      if (o === c || o.ahead === c || Math.abs(o.x - c.x) > 90 || Math.abs(o.z - c.z) > 90) continue;
      for (const e of o.route) {
        const d = e.at - o.s; if (d > 70) break;
        if (!e.p.node || d < 0 || o.claimed.has(e) || !at.has(e.p.node) || yields(e.p)) continue;
        if (d < GAP * Math.max(o.v, 0.1) + 1 && group.some(({ p }) => !compatible(p, e.p))) return true;
      }
    }
    return false;
  }
  function move(c, dt) {
    c.s += c.v * dt;
    while (c.route.length > 1 && c.s > c.route[0].at + c.route[0].p.len + LEN + 0.2) { // its tail is clear of the first piece
      const e = c.route.shift();
      if (c.claimed.delete(e)) e.p.node.holders.delete(c);
    }
    pose(c); c.blink = signalOf(c);
    c.still = c.v < 0.2 ? c.still + (c.atLight ? 0 : dt) : 0; // (waiting at a red light isn't being stuck)
  }

  // others: more bodies in the way, e.g. pedestrians ({ x, z, h, v, r })
  function step(dt, player, others = []) {
    time += dt;
    for (const s of graph.signals || []) { s.state = lightAt(s.e.signal, time); s.walk = walkLeft(s.e.signal.ctrl, time); }
    const bodies = cars.concat(player ? [player] : [], others);
    for (const c of cars) drive(c, dt, bodies);
    for (const c of cars) move(c, dt);
    if (!player) return;
    if ((retune -= dt) <= 0) { retune = 5; retarget(player.x, player.z); }
    for (const c of cars.slice()) {
      const d = Math.hypot(c.x - player.x, c.z - player.z), end = c.route.at(-1);
      if (d > radius + 70 || ((c.still > (c.dead ? 8 : 45) || (c.dead && c.s > end.at + end.p.len - 3)) && !seen(c.x, c.z))) drop(c);
    }
    if (cars.length < target && (spawnT -= dt) <= 0) { spawnT = 0.25; fill(player.x, player.z, 150, 1); }
  }
  function hit(x, z) {
    return carAt(cars, x, z);
  }
  const clear = (x, z, r) => { for (const c of cars.slice()) if (Math.hypot(c.x - x, c.z - z) < r) drop(c); };
  return { cars, step, hit, clear, setLevel, add, get target() { return target; } };
}
