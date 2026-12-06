import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roadTunnels, isTunnel, DEPTH, CLEAR, GRADE } from '../road-tunnels.js';
import { onLevel } from '../bridge-decks.js';

const road = (g, t = {}, hw = 3.5) => ({ g, t: { highway: 'primary', ...t }, hw, walk: true });
const flat = () => 0;
const across = p => road([[p[0], p[1] - 50], p, [p[0], p[1] + 50]]); // a street across a portal (a junction: no ramp taken from it)
const ends = g => [across(g[0]), across(g.at(-1))];

test('a tunnel runs down from its portals to DEPTH, open while shallow, covered under what crosses it', () => {
  const tun = road([[-150, 0], [150, 0]], { tunnel: 'yes' }), street = road([[0, -60], [0, 60]], {}, 5);
  const roads = [tun, street, ...ends(tun.g)], T = roadTunnels(roads, [], flat);
  assert.equal(T.drop.size, 0); assert.equal(tun.tunnel, true); assert.equal(tun.walk, false); assert.ok(!street.tunnel);
  assert.deepEqual(T.low(0, 0), { y: -DEPTH, open: false });
  const ramp = T.low(-140, 1); assert.ok(ramp.open && Math.abs(ramp.y + GRADE * 10) < 0.5, JSON.stringify(ramp));
  assert.ok(T.low(-150, 0).y > -0.5, 'level with the street at the portal');
  assert.equal(T.low(0, 20), null, 'outside the tube');
  assert.equal(T.low(200, 0), null);
  const n = 300, m = T.cut(150, n), at = (x, z) => m[Math.floor((z + 150) / 1) * n + Math.floor((x + 150) / 1)];
  assert.equal(at(-130, 0), 255, 'the ground is cut over the cutting'); assert.equal(at(0, 0), 0, 'not over the tube'); assert.equal(at(-130, 30), 0);
  assert.equal(at(-149.5, 0), 0, 'nor at the very portal, where the cutting is no depth yet');
});

test('the ground under the street sets the depth, and the floor never rises above the ground', () => {
  const hill = (x) => Math.max(0, 30 - Math.abs(x) * 0.3); // a hill 30 m high in the middle
  const T = roadTunnels([road([[-150, 0], [150, 0]], { tunnel: 'yes' }), ...ends([[-150, 0], [150, 0]])], [], (x) => hill(x));
  const mid = T.low(0, 0); assert.ok(Math.abs(mid.y - (hill(0) - DEPTH)) < 0.7, `${mid.y}`); // (sampled every 4 m)
  for (let x = -150; x <= 150; x += 7) { const f = T.low(x, 0); assert.ok(f.y <= hill(x) + 1e-9); }
});

test('a short underpass needs its mapped ramps; without them, or under an open crossing, it stays a street (left out under a building)', () => {
  const short = road([[-30, 0], [30, 0]], { tunnel: 'yes' }), street = () => road([[0, -40], [0, 40]], {}, 5);
  const T0 = roadTunnels([short, street(), ...ends(short.g)], [], flat);
  assert.equal(T0.drop.size, 0, 'too short to get under the street: a street through'); assert.ok(!short.tunnel); assert.equal(T0.low(0, 0), null);
  const s0 = road([[-30, 0], [30, 0]], { tunnel: 'yes' }); assert.ok(roadTunnels([s0, street(), ...ends(s0.g)], [], flat, () => true).drop.has(s0), 'under a building: left out');
  const a = road([[-110, 0], [-30, 0]], { layer: '-1' }), b = road([[30, 0], [110, 0]], { cutting: 'yes' }), s2 = road([[-30, 0], [30, 0]], { tunnel: 'yes' });
  const T1 = roadTunnels([a, s2, b, street(), ...ends([[-110, 0], [110, 0]])], [], flat);
  assert.equal(T1.drop.size, 0); assert.ok(a.tunnel && b.tunnel && s2.tunnel);
  assert.equal(T1.low(0, 0).open, false); assert.ok(T1.low(-100, 0).open);
  const loose = road([[200, 50], [300, 50]], { layer: '-1' }); roadTunnels([loose, road([[-150, 0], [150, 0]], { tunnel: 'yes' }), ...ends([[-150, 0], [150, 0]])], [], flat);
  assert.ok(!loose.tunnel, 'a sunken road joined to no tunnel stays a street');
  const path = { g: [[-100, -5], [-100, 5]], t: { highway: 'footway' } }, t3 = road([[-150, 0], [150, 0]], { tunnel: 'yes' });
  roadTunnels([t3, ...ends(t3.g)], [path], flat); assert.ok(!t3.tunnel, 'a path over the open cutting keeps it a street');
  const twin = [road([[-150, 0], [150, 0]], { tunnel: 'yes', oneway: 'yes' }), road([[-150, 0], [0, 6], [150, 0]], { tunnel: 'yes', oneway: 'yes' })];
  const TT = roadTunnels([...twin, ...ends([[-150, 0], [150, 0]])], [], flat); assert.ok(twin.every(r => r.tunnel) && TT.low(0, 0).y === -DEPTH, 'twin bores share their portals');
  const ramp = road([[0, 0], [120, 0]], { tunnel: 'yes', highway: 'service' }), R = roadTunnels([ramp, road([[-50, 0], [0, 0]])], [], flat);
  assert.equal(R.low(119, 0).y, -DEPTH, 'a ramp down to a car park: its far end, meeting no street, stays down'); assert.ok(R.segs.some(s => s.b.dead || s.a.dead));
});

test('a tunnel running straight on into a street takes its first metres as a ramp; at a junction it starts level', () => {
  const tun = road([[-60, 0], [60, 0]], { tunnel: 'yes' }), west = road([[-300, 0], [-60, 0]], { oneway: 'yes' }), east = road([[60, 0], [70, 0], [100, 0]], { oneway: 'yes' });
  east.nodes = [7, 8, 9]; west.nodes = [1, 2];
  const roads = [west, tun, east, road([[0, -40], [0, 40]], {}, 5)], T = roadTunnels(roads, [], flat);
  assert.equal(T.drop.size, 0); assert.ok(tun.tunnel, 'deep enough under the street now');
  assert.equal(roads.length, 5, 'the long street split in two'); const [a, b] = roads.slice(0, 2);
  assert.ok(a.g[0][0] === -300 && b.g.at(-1)[0] === -60 && Math.abs(a.g.at(-1)[0] - b.g[0][0]) < 1e-9, 'each part keeps its direction');
  assert.ok(Math.abs(a.g.at(-1)[0] + 60 + 57) < 0.1); assert.ok(b.tunnel && !a.tunnel); assert.deepEqual([a.nodes, b.nodes], [[1, null], [null, 2]]);
  assert.ok(east.tunnel, 'a short street on: all of it'); assert.equal(T.low(-60 - 57 + 1, 0).y > -0.5, true);
  assert.ok(T.low(-60, 0).y < -CLEAR, 'covered from where the tunnel is mapped');
  const t2 = road([[-60, 0], [60, 0]], { tunnel: 'yes' }), r2 = [t2, road([[-300, 0], [-60, 0]]), road([[-60, 0], [-60, 100]]), across([60, 0])];
  roadTunnels(r2, [], flat); assert.equal(r2.length, 4, 'a junction at its end: no ramp taken');
});

test('ways joined underground share one floor, and only building passages are not tunnels', () => {
  const main = road([[-200, 0], [0, 0], [200, 0]], { tunnel: 'yes' }), branch = road([[0, 0], [150, 120]], { tunnel: 'yes' });
  const T = roadTunnels([main, branch, ...ends(main.g), road([[150, 120], [200, 120]])], [], flat);
  assert.equal(T.low(0, 0).y, -DEPTH, 'no portal where the branch meets the main tube'); assert.equal(T.low(0, 0).open, false);
  assert.ok(T.low(148, 118).open);
  assert.ok(isTunnel({ tunnel: 'yes' }) && isTunnel({ tunnel: 'culvert' }) && !isTunnel({ tunnel: 'building_passage' }) && !isTunnel({ tunnel: 'no' }) && !isTunnel({}));
  assert.equal(roadTunnels([road([[0, 0], [100, 0]])], [], flat).low(50, 0), null);
});

test('onLevel: down in the tunnel for what is down there, the street for what is on it, the cutting for everything', () => {
  const T = roadTunnels([road([[-150, 0], [150, 0]], { tunnel: 'yes' }), ...ends([[-150, 0], [150, 0]])], [], flat), h = onLevel(flat, () => null, T.low);
  assert.equal(h(0, 0, -DEPTH), -DEPTH); assert.equal(h(0, 0, 0), 0); assert.equal(h(0, 0), 0, 'buildings and trees: the ground');
  assert.equal(h(0, 0, Infinity), 0, 'a car put down from above lands on the street');
  assert.ok(h(-140, 0, 0) < -0.5, 'no street over the cutting'); assert.equal(h(0, 30, -DEPTH), 0, 'beside the tube: the ground');
  assert.ok(CLEAR > 2.5 + 0.5);
});
