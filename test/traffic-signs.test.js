import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareRoads } from '../road-layout.js';
import { roadRules } from '../road-signs.js';
import { laneGraph, createTraffic } from '../traffic.js';
import { tagSpeed, ranStop, HALT } from '../traffic-signs.js';
import { seeded } from '../geom.js';

const street = (g, nodes, t = {}) => ({ g, nodes, hw: 3.5, walk: true, name: '', t: { highway: 'residential', ...t }, type: t.highway || 'residential', drive: true });

// a main road east-west through x = -300 … 300 and a side street meeting it from the south at x = 0 (z > 0 is south)
function tee(style = 'eu', side = {}) {
  const roads = [street([[-300, 0], [0, 0], [300, 0]], [1, 2, 3], { highway: 'primary' }), street([[0, 0], [0, 120]], [2, 4], side)];
  const { junctions } = prepareRoads(roads, 'right'), rules = roadRules(roads, junctions, { style });
  const graph = laneGraph(roads, junctions, 500, null, rules.lines);
  const edge = (x, z, dx, dz) => graph.edges.find(e => e.g[0][0] === x && e.g[0][1] === z && e.dirA[0] * dx + e.dirA[1] * dz > 0.99);
  return { rules, graph, east: edge(-300, 0, 1, 0), west: edge(300, 0, -1, 0), north: edge(0, 120, 0, -1), out: edge(0, 0, 1, 0) };
}
const route = (c, next) => { c.next = next; c.route.length = 1; return c; };

test('speed limits come from maxspeed, its direction and the zone a street is in', () => {
  const kmh = t => { const v = tagSpeed({ t }); return v && Math.round(v * 3.6); };
  assert.equal(kmh({ maxspeed: '30' }), 30);
  assert.equal(kmh({ maxspeed: '20 mph' }), 32);
  assert.equal(kmh({ maxspeed: 'DE:zone30' }), 30);
  assert.equal(kmh({ 'zone:maxspeed': 'DE:30' }), 30);
  assert.equal(kmh({ maxspeed: 'GB:zone20' }), 32); // (British zones are in mph)
  assert.equal(kmh({ maxspeed: 'FR:urban' }), null); // (no number: the road type decides)
  assert.equal(kmh({ maxspeed: '300' }), null);
  assert.equal(Math.round(tagSpeed({ t: { maxspeed: '50', 'maxspeed:backward': '30' } }, -1) * 3.6), 30);
  assert.equal(Math.round(tagSpeed({ t: { maxspeed: '50', 'maxspeed:backward': '30' } }, 1) * 3.6), 50);
});

test('a 30 zone drives slower than a 50', () => {
  const fast = (t) => { const { east } = tee('eu'), roads = [street([[-300, 0], [300, 0]], [1, 2], t)], g = laneGraph(roads, prepareRoads(roads, 'right').junctions, 500); return g.edges[0].speed * 3.6; };
  assert.ok(Math.abs(fast({ maxspeed: '30' }) - 30) < 0.1 && Math.abs(fast({ maxspeed: '50' }) - 50) < 0.1);
});

test('the side street\'s lane into the junction gets the give-way line, the main road none', () => {
  const { rules, graph, east, west, north } = tee();
  const line = rules.lines.find(l => l.road.type === 'residential');
  assert.equal(line.kind, 'give_way'); assert.ok(line.dz < -0.99, 'the line faces the traffic coming north'); // (dx, dz: the way it comes)
  assert.equal(north.sign, 'give_way');
  assert.ok(!east.sign && !west.sign);
  assert.equal(graph.stops.length, 0);
  assert.equal(tee('na').north.sign, 'stop');
  assert.equal(tee('na').graph.stops.length, 1);
});

test('giving way: the main road\'s cars never stop for the side street, which waits for a gap', () => {
  const { graph, east, north, out } = tee(), sim = createTraffic(graph, { rand: seeded(5) });
  const turnRight = graph.edges.find(e => e.from === north.to && e.dirA[0] > 0.99); // (right, into the eastbound lane)
  const main = []; let side = null, slowest = Infinity, through = -1, gapAtEntry = Infinity;
  for (let t = 0; t < 75 * 30; t++) {
    if (t % (30 * 3) === 0 && t < 30 * 30) main.push(route(sim.add(east, 0, east.lanes[0].len - 150), out)); // every 3 s, about 40 m apart: no gap
    if (t === 30 * 8) side = route(sim.add(north, 0, north.lanes[0].len - 40), turnRight); // (there while the stream passes)
    sim.step(1 / 30, null);
    for (const c of main) if (c.x > -60 && c.x < -5) slowest = Math.min(slowest, c.v); // (coming up to the junction)
    if (side && through < 0 && side.x > 6) { through = t / 30; for (const c of main) if (c.x < 0) gapAtEntry = Math.min(gapAtEntry, -c.x / Math.max(c.v, 0.1)); }
  }
  assert.ok(slowest > 8, 'a main road car slowed to ' + slowest.toFixed(1) + ' m/s');
  assert.ok(through > 38, 'the side street\'s car pulled out at ' + through.toFixed(1) + ' s, into the stream');
  assert.ok(gapAtEntry > 2, 'it pulled out ' + gapAtEntry.toFixed(1) + ' s ahead of a main road car');
});

test('a stop sign: the car halts at the line even with the main road empty, then goes', () => {
  const { graph, north } = tee('na'), sim = createTraffic(graph, { rand: seeded(2) });
  const c = route(sim.add(north, 0, north.lanes[0].len - 40), graph.edges.find(e => e.from === north.to && e.dirA[0] > 0.99));
  let stopped = false, out = false;
  for (let t = 0; t < 30 * 20 && !out; t++) { sim.step(1 / 30, null); if (c.v < 0.3 && c.z > 3 && c.z < 20) stopped = true; if (c.x > 6) { out = true; assert.ok(stopped, 'it went through without stopping'); } }
  assert.ok(out, 'it never pulled out');
  const free = tee('eu'), sim2 = createTraffic(free.graph, { rand: seeded(2) }), c2 = route(sim2.add(free.north, 0, free.north.lanes[0].len - 40), free.graph.edges.find(e => e.from === free.north.to && e.dirA[0] > 0.99));
  let low = Infinity; for (let t = 0; t < 30 * 20 && c2.x < 6; t++) { sim2.step(1 / 30, null); low = Math.min(low, c2.v); }
  assert.ok(low > 0.3, 'giving way to an empty road, it rolls on (' + low.toFixed(2) + ' m/s)');
});

test('running a stop sign is crossing its line without having stood still within HALT m of it', () => {
  const { graph } = tee('na'), [s] = graph.stops, at = d => [s.cx - s.ux * d, s.cz - s.uz * d];
  const [ax, az] = at(1), [bx, bz] = at(-1);
  assert.equal(ranStop(graph.stops, ax, az, bx, bz, null), s);
  assert.equal(ranStop(graph.stops, ax, az, bx, bz, at(3)), null);
  assert.equal(ranStop(graph.stops, ax, az, bx, bz, at(HALT + 5)), s);
  assert.equal(ranStop(graph.stops, bx, bz, ax, az, null), null); // (backing over it)
});
