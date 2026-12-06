import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareRoads } from '../road-layout.js';
import { laneGraph } from '../traffic.js';
import { busRoutes, busLines, createBuses, BUS } from '../buses.js';
import { pointAt } from '../geom.js';

const region = { lat: 0, lon: 0 }, node = (id, x, z) => ({ type: 'node', id, lat: -z / 110574, lon: x / 111320 });
const street = (g, nodes) => ({ g, nodes, hw: 3.5, walk: true, name: '', t: { highway: 'residential' }, type: 'residential', drive: true });
function grid(n = 3, gap = 200) { // n × n two-way streets gap m apart
  const id = (i, j) => i * 100 + j, at = k => (k - (n - 1) / 2) * gap, roads = [];
  for (let j = 0; j < n; j++) roads.push(street([...Array(n)].map((_, i) => [at(i), at(j)]), [...Array(n)].map((_, i) => id(i, j))));
  for (let i = 0; i < n; i++) roads.push(street([...Array(n)].map((_, j) => [at(i), at(j)]), [...Array(n)].map((_, j) => id(i, j))));
  const { junctions } = prepareRoads(roads, 'right');
  return laneGraph(roads, junctions, 500);
}
const route = (id, refs, tags = {}) => ({ type: 'relation', id, tags: { type: 'route', route: 'bus', ref: '38', ...tags }, members: refs.map(([ref, role]) => ({ type: 'node', ref, role })) });

test('a bus line\'s stops come in order, a stop and its platform once, only inside the area', () => {
  const els = [node(1, -150, 4), node(2, -150, 9), node(3, -20, 4), node(4, 150, 4), node(5, 900, 4), route(10, [[1, 'stop'], [2, 'platform'], [3, 'platform'], [4, 'platform'], [5, 'platform']], { colour: '#123456' }),
    route(11, [[1, 'stop'], [2, 'platform'], [3, 'platform'], [4, 'platform']]), route(12, [[4, 'platform']])];
  const r = busRoutes(els, region, 500);
  assert.equal(r.length, 1, 'the same stops twice count once, a single stop is no line');
  assert.equal(r[0].ref, '38'); assert.equal(r[0].colour, '#123456');
  assert.deepEqual(r[0].stops.map(p => Math.round(p[0])), [-150, -20, 150]);
});

test('a line runs by road from stop to stop, in the kerbside lane', () => {
  const graph = grid(), lines = busLines([{ ref: '38', colour: null, stops: [[-150, -4], [-20, -4], [150, -4]] }], graph);
  assert.equal(lines.length, 1);
  const [l] = lines;
  assert.ok(Math.abs(l.L - 300) < 30, 'about 300 m: ' + l.L);
  assert.equal(l.stops.length, 3); assert.equal(l.stops[0], 0); assert.equal(l.stops.at(-1), l.L);
  assert.ok(l.g.every(p => Math.abs(p[1]) < 4), 'along the street, on its side of the road');
});

test('buses call at their stops, keep behind what\'s ahead, and come back on the timetable', () => {
  const graph = grid(), lines = busLines([{ ref: '1', colour: null, stops: [[-180, -4], [0, -4], [180, -4]] }], graph);
  const B = createBuses(lines, { every: 60 }), ln = lines[0];
  assert.ok(B.buses.length >= 0);
  B.buses.length = 0;
  let waited = 0;
  for (let i = 0; i < 2000; i++) { B.step(0.05, null, [], []); const b = B.buses.find(b => b.line === 0); if (b?.wait > 0 && Math.abs(b.s - ln.stops[1]) < 1) waited++; }
  assert.ok(waited > 50, 'it stood at the middle stop');
  B.buses.length = 0; for (let i = 0; i < 1400; i++) B.step(0.05, null, [], []); // (the next one sets off a minute later)
  const b = B.buses[0]; assert.ok(b, 'a bus on the line');
  const [px, pz] = pointAt(ln.g, ln.cum, b.s + 15), player = { x: px, z: pz, h: b.h, v: 0 };
  for (let i = 0; i < 400; i++) { B.step(0.05, player, [], []); const nose = Math.hypot(b.x + Math.cos(b.h) * BUS.len / 2 - px, b.z - Math.sin(b.h) * BUS.len / 2 - pz); assert.ok(nose > 2.5, 'kept its distance: ' + nose); }
});
