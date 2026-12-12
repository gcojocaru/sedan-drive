import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareRoads } from '../road-layout.js';
import { laneGraph, createTraffic } from '../traffic.js';
import { walkGraph, createPedestrians, crowdFor, ranZebra, SIDEWALK, CROSSWALK, PEOPLE } from '../pedestrians.js';
import { seeded } from '../geom.js';

const street = (g, nodes, t = {}) => ({ g, nodes, hw: 3.5, walk: true, name: '', t: { highway: 'residential', ...t }, type: 'residential', drive: true });
// world.js's roadAt, for straight test roads: the nearest drivable segment and how far outside it (m)
const lookup = roads => (x, z) => {
  let drv = null, de = Infinity;
  for (const r of roads) for (let i = 1; i < r.g.length; i++) {
    const [ax, az] = r.g[i - 1], dx = r.g[i][0] - ax, dz = r.g[i][1] - az, l2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const e = Math.hypot(x - ax - dx * t, z - az - dz * t) - r.hw;
    if (e < de) { de = e; drv = { ax, az, dx, dz, l2, hw: r.hw, r }; }
  }
  return { drv, de, any: drv, ae: de };
};
// n × n streets `gap` m apart, with sidewalks; the traffic graph and the walk graph over them
function town(n = 3, gap = 100, extra = {}) {
  const id = (i, j) => i * 100 + j, at = k => (k - (n - 1) / 2) * gap, roads = [];
  for (let j = 0; j < n; j++) roads.push(street([...Array(n)].map((_, i) => [at(i), at(j)]), [...Array(n)].map((_, i) => id(i, j))));
  for (let i = 0; i < n; i++) roads.push(street([...Array(n)].map((_, j) => [at(i), at(j)]), [...Array(n)].map((_, j) => id(i, j))));
  const { junctions } = prepareRoads(roads, 'right'), graph = laneGraph(roads, junctions, 500, extra.signals ?? null), roadAt = lookup(roads);
  const walks = walkGraph(roads, extra.paths || [], junctions, { armBack: graph.armBack, roadAt, crossings: extra.crossings || [] });
  return { roads, junctions, graph, walks, roadAt };
}
const reach = (walks, from) => { const seen = new Set([from]), q = [from]; while (q.length) for (const e of q.pop().edges) for (const n of [e.a, e.b]) if (!seen.has(n)) { seen.add(n); q.push(n); } return seen; };

test('sidewalks run along both kerbs, with a crosswalk over every arm and a way round every corner', () => {
  const { walks, graph } = town();
  const crossings = walks.edges.filter(e => e.cross), middle = crossings.filter(e => e.cross.at[0] === 0 && e.cross.at[1] === 0);
  assert.equal(middle.length, 4, 'four crosswalks at the crossroads');
  const east = middle.find(e => e.cross.dir[0] > 0.99), back = graph.armBack(east.cross.road, 1, 1);
  for (const p of east.pts) assert.ok(Math.abs(p[0] - (back + CROSSWALK)) < 1e-9, 'the crosswalk runs ' + (back + CROSSWALK) + ' m out, at ' + p[0]);
  assert.ok(Math.abs(Math.abs(east.pts[0][1]) - (3.5 + SIDEWALK)) < 1e-9, 'from sidewalk to sidewalk');
  const along = walks.edges.find(e => !e.cross && e.pts.every(p => p[1] > 0 && p[1] < 10 && p[0] > 5 && p[0] < 95));
  assert.ok(along && along.pts.every(p => Math.abs(p[1] - (3.5 + SIDEWALK)) < 1e-9), 'a sidewalk along the kerb of the road along z = 0');
  assert.equal(reach(walks, walks.nodes[0]).size, walks.nodes.length, 'every walkway connects');
});

test('a footway ending near a sidewalk is joined to it, not one that would need to cross the road; mapped crossings go kerb to kerb', () => {
  const near = { g: [[20, 30], [20, 6.8]], type: 'footway', t: {} }, across = { g: [[60, -30], [60, -7.4]], type: 'footway', t: {} };
  const { walks } = town(3, 100, { paths: [near, across], crossings: [[30, 0]] });
  const foot = walks.edges.find(e => e.pts[0][0] === 20 && e.pts[0][1] === 30), stub = walks.edges.find(e => e.pts[0][0] === 60);
  assert.ok(reach(walks, foot.a).size > 50, 'the footway reaches the sidewalks');
  const zebra = walks.edges.find(e => e.cross && !e.cross.at);
  assert.ok(zebra && Math.abs(zebra.pts[0][0] - 30) < 1e-9 && zebra.a.edges.length > 1 && zebra.b.edges.length > 1, 'the mapped crossing is joined at both kerbs');
  assert.ok(stub, 'the other footway is kept');
});

// how far into a carriageway (m) each person is, unless they are on a crossing
const stray = (people, roadAt) => people.filter(p => !p.edge.cross && roadAt(p.x, p.z).de < -0.3);

test('people walk the sidewalks and keep off the road except at crossings', () => {
  const { walks, roadAt } = town(3, 100, { crossings: [[30, 0]] }), sim = createPedestrians(walks, { rand: seeded(3) });
  sim.setLevel(3, 0, 0);
  assert.ok(sim.people.length > 30, sim.people.length + ' people');
  let crossed = 0, bad = 0;
  for (let t = 0; t < 30 * 90; t++) { sim.step(1 / 30, { x: 0, z: 0, h: 0, v: 0 }); bad += stray(sim.people, roadAt).length; crossed += sim.people.filter(p => p.edge.cross && p.state === 'walk').length; }
  assert.equal(bad, 0, 'nobody walked in the road');
  assert.ok(crossed > 0, 'and some crossed it');
});

test('at a light people cross in its walk phase, never while a car there has green, and are over before it ends', () => {
  const { walks, graph } = town(3, 100, { signals: [[0, 0]] }), traffic = createTraffic(graph, { rand: seeded(8) }), sim = createPedestrians(walks, { rand: seeded(9) });
  const lit = walks.edges.filter(e => e.cross?.at && e.cross.at[0] === 0 && e.cross.at[1] === 0);
  for (const e of lit) for (const k of [0, 1, 2]) { const p = sim.add(e, 0, 1); p.state = 'kerb'; p.speed = 1.1 + k * 0.1; }
  for (let i = 0; i < 12; i++) { const e = graph.signals[i % 4].e; traffic.add(e, 0, Math.max(2, e.lanes[0].len - 15 - 9 * Math.floor(i / 4))); }
  let started = 0, wrong = 0, caught = 0;
  const was = new Map(sim.people.map(p => [p, p.state]));
  for (let t = 0; t < 30 * 150; t++) {
    traffic.step(1 / 30, null, sim.crossing); sim.step(1 / 30, null, traffic.cars, graph.signals);
    for (const p of sim.people) {
      if (was.get(p) === 'kerb' && p.state === 'walk' && p.edge.cross?.heads?.length) { started++; if (graph.signals.some(h => h.state !== 'red' || !(h.walk > 0))) wrong++; }
      if (p.edge.cross?.heads?.length && p.state === 'walk' && graph.signals.some(h => h.state === 'green')) caught++;
      was.set(p, p.state);
    }
  }
  assert.ok(started >= 12, started + ' crossings started');
  assert.equal(wrong, 0, 'nobody stepped out unless every light at the junction was red, in the walk phase');
  assert.equal(caught, 0, 'and nobody was still crossing when cars got green');
  assert.ok(lit.every(e => e.cross.heads.length === 4), 'every light at the junction counts, not only the crossed road\'s');
});

test('away from lights people wait for a gap, and cars stop for people on a crossing', () => {
  const roads = [street([[-200, 0], [200, 0]], [1, 2])], { junctions } = prepareRoads(roads, 'right'), graph = laneGraph(roads, junctions, 500);
  const walks = walkGraph(roads, [], junctions, { armBack: graph.armBack, roadAt: lookup(roads), crossings: [[0, 0]] });
  const zebra = walks.edges.find(e => e.cross), sim = createPedestrians(walks, { rand: seeded(1) }), traffic = createTraffic(graph, { rand: seeded(2) });
  const p = sim.add(zebra, zebra.a.z > 0 ? 0 : zebra.len, zebra.a.z > 0 ? 1 : -1); p.state = 'kerb';
  const car = traffic.add(graph.edges.find(e => e.dirA[0] > 0), 0, 170); car.v = 9; // coming from the west, 30 m from the crossing at x = 0
  let left = null;
  for (let t = 0; t < 30 * 40 && !left; t++) { traffic.step(1 / 30, null, sim.crossing); sim.step(1 / 30, null, traffic.cars, []); if (p.state === 'walk') left = { x: car.x }; }
  assert.ok(left && left.x > 2.5, 'they waited for the car to pass the crossing (it was at ' + left?.x + ')');
  // and the other way round: a person already on the crossing stops the next car
  const next = traffic.add(graph.edges.find(e => e.dirA[0] > 0), 0, 150); next.v = 9;
  sim.people.length = 0; const q = sim.add(zebra, zebra.len / 2, 1); q.speed = 0; // stood still in the middle of it
  for (let t = 0; t < 30 * 30; t++) { traffic.step(1 / 30, null, sim.people); sim.step(1 / 30, null, traffic.cars, []); }
  assert.ok(next.x < -2 && next.v < 0.1, 'the car waits before the crossing, at ' + next.x);
});

test('people get out of the way of the player, and a car can tell who it would touch', () => {
  const { walks } = town(), sim = createPedestrians(walks, { rand: seeded(4) });
  const e = walks.edges.find(e => !e.cross && e.pts.every(p => p[1] > 0 && p[1] < 10 && p[0] > 5 && p[0] < 95)), p = sim.add(e, e.len / 2, 1);
  const player = { x: p.x - 25, z: p.z, h: 0, v: 10 };
  let touched = 0;
  for (let t = 0; t < 30 * 4; t++) { player.x += player.v / 30; sim.step(1 / 30, player); if (sim.hit(player.x, player.z, player.h)) touched++; }
  assert.equal(touched, 0, 'they stepped aside');
  const q = sim.add(e, e.len / 2, 1);
  assert.equal(sim.hit(q.x + 1, q.z, 0)?.id, q.id);
  assert.equal(sim.hit(q.x + 1, q.z - 2, 0)?.id ?? null, null);
  sim.bump(q, q.x - 1, q.z);
  assert.equal(q.state, 'stagger');
  sim.setLevel(0, 0, 0);
  assert.equal(sim.people.length, 0);
  assert.equal(PEOPLE[0][0], 'Off');
});

test('people passing a seat stop there a while, facing its way, then walk on; a corner turns them gradually', () => {
  const { walks } = town(), seat = { x: 30, z: 6.5, face: 1, sit: true };
  const sim = createPedestrians(walks, { rand: seeded(5), seats: [seat] });
  const e = walks.edges.find(f => f.seats), q = e.seats[0];
  assert.ok(e && !e.cross, 'the seat sits on the sidewalk beside it');
  let sat = 0, left = false, maxTurn = 0;
  for (let n = 0; n < 40 && !left; n++) {
    const p = sim.add(e, q.s - 1.5 * (e.len > q.s + 2 ? 1 : -1), 1);
    p.dir = q.s > p.s ? 1 : -1;
    for (let t = 0; t < 30 * 120 && !left; t++) {
      const h = p.h; sim.step(1 / 30);
      if (p.state !== 'rest') maxTurn = Math.max(maxTurn, Math.abs(Math.atan2(Math.sin(p.h - h), Math.cos(p.h - h))));
      if (p.seat && p.k >= 1) { sat++; assert.ok(Math.hypot(p.x - seat.x, p.z - seat.z) < 1e-6 && p.v === 0, 'on the seat, still'); if (sat > 30) assert.ok(Math.abs(Math.atan2(Math.sin(p.h - 1), Math.cos(p.h - 1))) < 0.01, 'facing its way'); }
      if (sat && !p.seat) { left = true; assert.equal(q.by, null, 'the seat is free again'); }
    }
    if (!sat) sim.clear(p.x, p.z, 0.1);
  }
  assert.ok(left, 'someone sat down and got up again');
  assert.ok(maxTurn < 0.3, 'no snapping round: at most ' + maxTurn.toFixed(2) + ' rad in a frame');
});

test('fewer people are out late at night and in bad weather; rain and snow put umbrellas up', () => {
  assert.deepEqual(crowdFor('clear', 14), { share: 1, wet: false });
  assert.ok(crowdFor('clear', 3).share < 0.5 && crowdFor('clear', 22).share < 1, 'night and late evening');
  assert.ok(crowdFor('storm', 14).share < crowdFor('rain', 14).share && crowdFor('rain', 14).share < 1);
  assert.ok(crowdFor('rain', 14).wet && crowdFor('snow', 14).wet && !crowdFor('fog', 14).wet && !crowdFor('overcast', 14).wet);
  assert.equal(crowdFor('clear', 26).share, crowdFor('clear', 2).share, 'past midnight wraps round');
  const { walks } = town(), sim = createPedestrians(walks, { rand: seeded(6) }), player = { x: 0, z: 0, h: 0, v: 0 };
  sim.setLevel(2, 0, 0); for (let t = 0; t < 30 * 20; t++) sim.step(1 / 30, player);
  const dry = sim.people.length; assert.ok(dry > 20 && sim.people.every(p => !p.umbrella));
  sim.setMood(crowdFor('storm', 14)); for (let t = 0; t < 30 * 60; t++) sim.step(1 / 30, player);
  assert.ok(sim.people.length <= Math.round(dry * 0.3) + 1, sim.people.length + ' of ' + dry + ' still out in the storm');
  assert.ok(sim.people.length && sim.people.every(p => p.umbrella), 'umbrellas up');
});

test('in rain nobody sits on an open seat, and whoever was gets up; a shelter roof keeps its seats in use', () => {
  const { walks } = town(), open = { x: 30, z: 6.5, face: 1, sit: true }, roofed = { x: -30, z: 6.5, face: 1, sit: true, roof: true };
  const sim = createPedestrians(walks, { rand: seeded(7), seats: [open, roofed] });
  const seats = walks.edges.flatMap(e => (e.seats || []).map(q => [e, q])), [eo, qo] = seats.find(([, q]) => !q.roof), [er, qr] = seats.find(([, q]) => q.roof);
  const sitter = sim.add(eo, qo.s, 1); sim.step(0); // (stepping 0 s places them)
  sitter.state = 'rest'; sitter.seat = qo; qo.by = sitter; sitter.k = 1; sitter.wait = 100;
  sim.setMood(crowdFor('rain', 14)); sim.step(1 / 30);
  assert.equal(sitter.seat, null, 'up off the open seat'); assert.equal(qo.by, null);
  let roofUsed = false;
  for (let n = 0; n < 40 && !roofUsed; n++) {
    const passer = sim.add(eo, Math.max(0, qo.s - 1.5), qo.s > 1.5 ? 1 : -1), other = sim.add(er, Math.max(0, qr.s - 1.5), qr.s > 1.5 ? 1 : -1);
    for (let t = 0; t < 30 * 4; t++) { sim.step(1 / 30); assert.notEqual(passer.seat, qo, 'never onto the open seat'); if (other.seat === qr) roofUsed = true; }
    assert.ok(!(other.seat === qr && other.k >= 1) || !other.umbrella, 'umbrella down under the roof');
    sim.clear(passer.x, passer.z, 0.1); if (!roofUsed) sim.clear(other.x, other.z, 0.1);
  }
  assert.ok(roofUsed, 'someone sat in the shelter');
});

// one street along z = 0 with a mapped crossing at x = 0 (zebra: people have priority there), a person at its south
// kerb waiting to cross and a car coming from the west `far` m off at 9 m/s
function zebraScene(zebra, far) {
  const roads = [street([[-200, 0], [200, 0]], [1, 2])], { junctions } = prepareRoads(roads, 'right'), graph = laneGraph(roads, junctions, 500);
  const walks = walkGraph(roads, [], junctions, { armBack: graph.armBack, roadAt: lookup(roads), crossings: [Object.assign([0, 0], { zebra })] });
  const edge = walks.edges.find(e => e.cross), sim = createPedestrians(walks, { rand: seeded(1) }), traffic = createTraffic(graph, { rand: seeded(2) });
  const p = sim.add(edge, edge.a.z > 0 ? 0 : edge.len, edge.a.z > 0 ? 1 : -1); p.state = 'kerb';
  const car = traffic.add(graph.edges.find(e => e.dirA[0] > 0), 0, 200 - far); car.v = 9;
  return { edge, sim, traffic, p, car, graph };
}

test('at a zebra people cross straight away, and the car stops for them, then drives on', () => {
  const { edge, sim, traffic, p, car } = zebraScene(true, 35);
  assert.ok(edge.cross.zebra, 'the mapped zebra marks its crossing');
  let set = null, closest = Infinity, over = null, stopped = false;
  for (let t = 0; t < 30 * 40; t++) {
    traffic.step(1 / 30, null, sim.crossing); sim.step(1 / 30, null, traffic.cars, []);
    if (set === null && p.state === 'walk') set = t / 30;
    if (p.edge === edge && p.state === 'walk') closest = Math.min(closest, Math.hypot(car.x - p.x, car.z - p.z));
    if (car.v < 0.1 && car.x < 0) stopped = true;
    if (over === null && p.edge !== edge) over = car.x;
  }
  assert.ok(set !== null && set < 1, 'they set off at ' + set + ' s');
  assert.ok(stopped, 'the car stopped for them');
  assert.ok(closest > 3.5, 'the car came within ' + closest.toFixed(1) + ' m of them on the zebra');
  assert.ok(over !== null && over < 0, 'they were over before the car went on');
  assert.ok(car.x > 50, 'and the car drove on (at x = ' + car.x.toFixed(0) + ')');
});

test('at a zebra a car too close to stop comfortably drives on, and they wait for it', () => {
  const { sim, traffic, p, car } = zebraScene(true, 10);
  let left = null, hard = 0;
  for (let t = 0; t < 30 * 20 && !left; t++) { traffic.step(1 / 30, null, sim.crossing); sim.step(1 / 30, null, traffic.cars, []); hard = Math.max(hard, car.brake); if (p.state === 'walk') left = car.x; }
  assert.ok(left > 2.5, 'they waited for the car (at ' + left + ')');
  assert.ok(hard < 4, 'it braked at ' + hard.toFixed(1) + ' m/s²');
});

test('driving over a zebra while someone waits at it or is on it is running it', () => {
  const { sim, traffic, edge } = zebraScene(true, 100);
  traffic.step(1 / 30, null, sim.crossing); for (let t = 0; t < 30; t++) sim.step(1 / 30, null, [], []);
  assert.ok(sim.held.includes(edge), 'held while they cross');
  assert.equal(ranZebra(sim.held, -5, 0.5, 5, 0.5), edge);
  assert.equal(ranZebra(sim.held, -5, 0.5, -2, 0.5), null, 'short of it');
  sim.people.length = 0; sim.step(1 / 30, null, [], []);
  assert.equal(sim.held.length, 0, 'nobody there: nothing held');
  const plain = zebraScene(false, 100); plain.sim.step(1 / 30, null, [], []);
  assert.ok(!plain.edge.cross.zebra && plain.sim.held.length === 0, 'an ordinary crossing holds nobody');
});

test('a busy street: at a zebra people cross at once, taking turns with the cars, which flow at least as well and never touch them', () => {
  const run = zebra => {
    const { edge, sim, traffic, graph } = zebraScene(zebra, 150);
    traffic.cars.length = 0; sim.people.length = 0;
    const ways = graph.edges.filter(e => e.from.arms.length === 1); // (from each end of the street)
    const waits = [], arrived = new Map(), through = new Set(); let touch = 0;
    for (let t = 0; t < 30 * 120; t++) {
      if (t % 150 === 0) for (const e of ways) traffic.add(e, 0, 2); // a car each way every 5 s
      if (t % 180 === 60 && t < 30 * 100) { const south = (t / 180 | 0) % 2, p = sim.add(edge, south ? 0 : edge.len, south ? 1 : -1); p.state = 'kerb'; arrived.set(p, t); } // someone every 6 s, either side
      traffic.step(1 / 30, null, sim.crossing); sim.step(1 / 30, null, traffic.cars, []);
      for (const [p, t0] of arrived) if (p.state === 'walk') { waits.push((t - t0) / 30); arrived.delete(p); }
      for (const p of sim.people) if (p.edge === edge && p.state === 'walk') for (const c of traffic.cars) if (traffic.hit(p.x, p.z) === c) touch++;
      for (const c of traffic.cars) if (Math.abs(c.x) < 3 && Math.abs(c.z) < 4) through.add(c.id);
    }
    waits.sort((a, b) => a - b);
    return { touch, waits, middle: waits[waits.length >> 1], longest: waits.at(-1), cars: through.size };
  };
  const z = run(true), plain = run(false), say = r => r.waits.length + ' crossed, waiting ' + r.middle.toFixed(1) + ' s (at most ' + r.longest.toFixed(1) + ' s), ' + r.cars + ' cars through';
  assert.equal(z.touch, 0, 'a car touched someone on the zebra');
  assert.ok(z.waits.length >= 15 && z.middle < 2 && z.longest < 15, 'zebra: ' + say(z));
  assert.ok(plain.middle > 5, 'an ordinary crossing makes them wait for gaps: ' + say(plain));
  assert.ok(z.cars >= 0.8 * plain.cars, 'zebra: ' + say(z) + '; ordinary: ' + say(plain));
});
