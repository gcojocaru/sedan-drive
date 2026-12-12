import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareRoads, laneLayout, signalled } from '../road-layout.js';
import { roadRules, placeSigns, speedOf, turnLanes, arrowShape, lineTris, signStyle, rankOf, isZebra } from '../road-signs.js';

const street = (g, type, t = {}, opts = {}) => ({ g, hw: 4, walk: true, type, t: { highway: type, ...t }, nodes: opts.nodes, ...opts });
function tee(sideTags = {}, mainTags = {}, side = 'right') { // a residential street (north from the middle) onto a secondary road (along x)
  const main = street([[-60, 0], [0, 0], [60, 0]], 'secondary', mainTags, { nodes: [1, 2, 3], hw: 5 });
  const minor = street([[0, 0], [0, 60]], 'residential', sideTags, { nodes: [2, 4] });
  const { junctions } = prepareRoads([main, minor], side);
  return { main, minor, roads: [main, minor], junctions };
}
const kinds = rules => rules.signs.map(s => s.kind).sort();

test('the minor street gives way to the main road, on its own kerb, facing the cars coming in', () => {
  const { roads, junctions, minor } = tee();
  const rules = roadRules(roads, junctions);
  assert.deepEqual(kinds(rules), ['give_way']);
  const [s] = rules.signs, [x, z] = s.spots[0];
  assert.deepEqual([s.dx, s.dz], [0, 1]); // (they come from the south, travelling north)
  assert.ok(x > minor.hw && x < minor.hw + 2.2 && z > 0, `${x}, ${z}`); // on the sidewalk to their right
  assert.ok(s.spots.every(([, q]) => q >= z - 1e-9)); // further spots are further back down the street
  const [line] = rules.lines; // the dashed line across the lane coming in only
  assert.equal(line.kind, 'give_way');
  assert.ok(Math.min(line.a[0], line.b[0]) > -1e-9 && Math.max(line.a[0], line.b[0]) > 3);
  assert.ok(lineTris(line).length >= 6);
  assert.deepEqual(kinds(roadRules(roads, junctions, { style: 'na' })), ['stop']); // two-way stops in North America
  // left-hand traffic: the left kerb, the left lane
  const left = tee({}, {}, 'left'), l = roadRules(left.roads, left.junctions);
  assert.ok(l.signs[0].spots[0][0] < -left.minor.hw && Math.max(l.lines[0].a[0], l.lines[0].b[0]) < 1e-9);
});

test('lights, mapped signs and equal streets leave the fallback out', () => {
  const { roads, junctions } = tee();
  assert.equal(roadRules(roads, junctions, { signals: [[2, 3]] }).signs.length, 0);
  // a mapped give way on the minor street: its own line and sign, no second one
  const stops = [{ id: 9, p: [0, 20], tags: { highway: 'give_way' } }];
  const minor = street([[0, 0], [0, 20], [0, 60]], 'residential', {}, { nodes: [2, 9, 4] }), main = roads[0];
  const j2 = prepareRoads([main, minor], 'right').junctions, r = roadRules([main, minor], j2, { stops });
  assert.deepEqual(kinds(r), ['give_way']); assert.equal(r.lines.length, 1);
  assert.deepEqual(r.signs[0].spots[0].map(v => Math.round(v * 100) / 100), [4.45, 20]);
  const stop = roadRules([main, minor], j2, { stops: [{ ...stops[0], tags: { highway: 'stop' } }] });
  assert.deepEqual([kinds(stop), stop.lines[0].kind], [['stop'], 'stop']);
  const even = tee().roads; even[0].type = 'residential';
  assert.equal(roadRules(even, prepareRoads(even, 'right').junctions).signs.length, 0); // (no one has priority)
  // a driveway (service) never gets a sign
  const drive = tee().roads; drive[1].type = 'service';
  assert.equal(roadRules(drive, prepareRoads(drive, 'right').junctions).signs.length, 0);
});

test('ways into a roundabout give way, even in North America', () => {
  const ring = street([[-20, 0], [0, -20], [20, 0], [0, 20], [-20, 0]], 'primary', { junction: 'roundabout' }, { nodes: [1, 2, 3, 4, 1] });
  const spoke = street([[20, 0], [70, 0]], 'primary', {}, { nodes: [3, 5] });
  const roads = [ring, spoke], { junctions } = prepareRoads(roads, 'right');
  assert.deepEqual(kinds(roadRules(roads, junctions, { style: 'na' })), ['give_way']);
});

test('a one-way street can be told from both ends', () => {
  const west = street([[-60, -50], [-60, 0], [-60, 50]], 'residential', {}, { nodes: [10, 1, 11] });
  const east = street([[60, -50], [60, 0], [60, 50]], 'residential', {}, { nodes: [12, 3, 13] });
  const one = street([[-60, 0], [60, 0]], 'residential', { oneway: 'yes' }, { nodes: [1, 3], hw: 3.6 });
  const roads = [west, east, one], { junctions } = prepareRoads(roads, 'right');
  const rules = roadRules(roads, junctions);
  const way = rules.signs.find(s => s.kind === 'one_way'), no = rules.signs.filter(s => s.kind === 'no_entry');
  assert.ok(way && way.spots[0][0] < 0 && way.dx < 0); // at the west end, where it may be entered, facing those turning in
  assert.equal(no.length, 2); // a wide street: on both kerbs at the east end
  for (const s of no) assert.ok(s.spots[0][0] > 0 && s.dx > 0);
  assert.ok(no[0].spots[0][1] * no[1].spots[0][1] < 0);
  // across a junction in the middle of the street, where it carries on one way: ONE WAY for those turning in, no NO ENTRY
  const cross = street([[0, -50], [0, 0], [0, 50]], 'residential', {}, { nodes: [20, 21, 22] });
  const a = street([[-60, 0], [0, 0]], 'residential', { oneway: 'yes' }, { nodes: [1, 21] }), b = street([[0, 0], [60, 0]], 'residential', { oneway: 'yes' }, { nodes: [21, 3] });
  const split = [west, east, cross, a, b], mid = roadRules(split, prepareRoads(split, 'right').junctions).signs.filter(s => Math.abs(s.spots[0][0]) < 30);
  assert.deepEqual(kinds({ signs: mid }), ['one_way']);
  // the way the street runs: oneway=-1 swaps the ends
  one.t.oneway = '-1'; one.lanes = null;
  const back = roadRules(roads, prepareRoads(roads, 'right').junctions);
  assert.ok(back.signs.find(s => s.kind === 'one_way').spots[0][0] > 0);
});

test('a speed limit is signed where it changes, for the traffic setting off under it', () => {
  const a = street([[-100, 0], [0, 0]], 'tertiary', { maxspeed: '50' }, { nodes: [1, 2] });
  const b = street([[0, 0], [100, 0]], 'tertiary', { maxspeed: '30' }, { nodes: [2, 3] });
  const roads = [a, b]; prepareRoads(roads, 'right');
  const rules = roadRules(roads, []), signs = rules.signs.filter(s => s.kind === 'speed');
  assert.equal(signs.length, 2);
  const into30 = signs.find(s => s.value === 30), into50 = signs.find(s => s.value === 50);
  assert.ok(into30.spots[0][0] > 5 && into30.dx < 0 && into30.spots[0][1] > 0); // eastbound, on their right (south)
  assert.ok(into50.spots[0][0] < -5 && into50.dx > 0 && into50.spots[0][1] < 0);
  b.t.maxspeed = '50';
  assert.equal(roadRules(roads, []).signs.length, 0);
  b.t.maxspeed = '30 mph';
  assert.equal(roadRules(roads, []).signs.filter(s => s.value === 30).length, 1);
  assert.deepEqual([speedOf('30 mph'), speedOf('50'), speedOf('FR:urban'), speedOf('none'), speedOf('300')], [{ n: 30, mph: true }, { n: 50, mph: false }, null, null, null]);
});

test('turn arrows lie on the lanes the traffic drives, before the junction', () => {
  for (const side of ['right', 'left']) {
    const main = street([[-80, 0], [0, 0], [80, 0]], 'secondary', {}, { nodes: [1, 2, 3], hw: 6 });
    const app = street([[0, 120], [0, 0]], 'primary', { oneway: 'yes', lanes: '3', 'turn:lanes': 'left|through|through;right' }, { nodes: [4, 2], hw: 6 });
    const roads = [main, app], { junctions } = prepareRoads(roads, side);
    const sets = roadRules(roads, junctions).arrows.filter(a => a.road === app);
    assert.equal(sets.length, 2); // near the junction and 25 m further back
    const L = laneLayout(app, side), mid = tri => tri.reduce((m, p) => [m[0] + p[0] / 3, m[1] + p[1] / 3], [0, 0]);
    for (const { tris } of sets) for (const tri of tris) {
      const [x, z] = mid(tri);
      assert.ok(z > 0 && z < 60, `${z}`);
      assert.ok(Math.abs(x) < L.edge, `${x}`); // within the carriageway
    }
    // the left-turn arrow (the first lane) is in the eastern lane: travelling south, left is east
    const xs = sets[0].tris.map(t => mid(t)[0]), lane = L.edge - 0.5 * L.width;
    assert.ok(Math.abs(Math.max(...xs) - lane) < 0.7, `${Math.max(...xs)} vs ${lane}`);
  }
  // a tag that doesn't match the lanes paints nothing
  const main = street([[-80, 0], [0, 0], [80, 0]], 'secondary', {}, { nodes: [1, 2, 3], hw: 6 });
  const app = street([[0, 120], [0, 0]], 'primary', { oneway: 'yes', lanes: '3', 'turn:lanes': 'left|through' }, { nodes: [4, 2], hw: 6 });
  assert.equal(roadRules([main, app], prepareRoads([main, app], 'right').junctions).arrows.length, 0);
});

test('arrow shapes, tags and styles', () => {
  assert.deepEqual(turnLanes('left|through;right||none'), [{ left: true, through: false, right: false }, { left: false, through: true, right: true }, null, null]);
  for (const k of [{ through: true }, { left: true }, { right: true }, { left: true, through: true, right: true }]) {
    const pts = arrowShape(k).flat(), ys = pts.map(p => p[1]);
    assert.ok(Math.max(...ys) + Math.min(...ys) < 1e-9 && Math.max(...ys) < 0.95, JSON.stringify(k)); // centred, within a lane
    assert.ok(Math.max(...pts.map(p => p[0])) <= 5.01 && Math.min(...pts.map(p => p[0])) >= 0);
  }
  const lean = arrowShape({ left: true }).flat(); // a left arrow's head lies left (+y) of its tail
  assert.ok(lean.find(p => p[0] === Math.max(...lean.map(q => q[0])))[1] > 0);
  assert.deepEqual([signStyle('US', 'North American'), signStyle('GB', 'British'), signStyle('FR', 'French'), signStyle('', 'generic')], ['na', 'gb', 'eu', 'eu']);
  assert.ok(rankOf('primary') > rankOf('primary_link') && rankOf('primary_link') > rankOf('secondary'));
});

test('signs stand on the first free spot, apart from other posts', () => {
  const signs = [{ kind: 'stop', spots: [[0, 0], [0, 2], [0, 4]], dx: 1, dz: 0 }, { kind: 'speed', value: 30, spots: [[0, 1], [0, 6]], dx: 1, dz: 0 }, { kind: 'no_entry', spots: [[9, 9]], dx: 0, dz: 1 }];
  const placed = placeSigns(signs, (x, z) => z !== 0 && x < 5, [[0, 4.5]]);
  assert.deepEqual(placed.map(s => [s.kind, s.x, s.z]), [['stop', 0, 2], ['speed', 0, 6]]);
  assert.equal(placed[1].value, 30);
});

test('signals: the junction nearest a mapped signal, else main roads crossing', () => {
  const u = (x, z) => [x, z];
  const cross = { p: [0, 0], arms: [u(1, 0), u(-1, 0), u(0, 1), u(0, -1)].map(v => ({ r: { type: 'primary', t: {} }, u: v })) };
  const far = { p: [100, 0], arms: cross.arms };
  assert.deepEqual([...signalled([cross, far], [[90, 5]])], [far]);
  assert.deepEqual([...signalled([cross, far], [])], [cross, far]);
  assert.equal(signalled([{ ...cross, arms: cross.arms.map(a => ({ ...a, r: { type: 'residential', t: {} } })) }], []).size, 0);
});

test('a zebra is a marked crossing without lights', () => {
  for (const t of [{ crossing: 'zebra' }, { crossing: 'uncontrolled' }, { crossing: 'marked' }, { 'crossing:markings': 'zebra' }, { 'crossing:markings': 'ladder:skewed' }, { crossing_ref: 'zebra' }]) assert.ok(isZebra(t), JSON.stringify(t));
  for (const t of [{}, { crossing: 'traffic_signals' }, { crossing: 'unmarked' }, { crossing: 'uncontrolled', 'crossing:markings': 'no' }, { crossing: 'zebra', 'crossing:signals': 'yes' }, { crossing: 'informal' }]) assert.ok(!isZebra(t), JSON.stringify(t));
});
