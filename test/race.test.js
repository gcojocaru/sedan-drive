import test from 'node:test';
import assert from 'node:assert/strict';
import { planRaces, createRace, progressOn, seedOf, courseId, nextHeat, formatTime, countdownText, standings, readBests, bestOf, withBest, courseKey, HEAT_MS } from '../race.js';
import { laneGraph, routeTo } from '../traffic.js';
import { prepareRoads } from '../road-layout.js';
import { deliveryNetwork } from '../delivery.js';

const street = (name, g, t = {}) => ({ name, g, t, type: 'residential', hw: 3.5 });
const course = (a, b, metres = 100) => ({ id: courseId(a, b), a, b, metres, route: { pts: [[a.x, a.z], [b.x, b.z]], cum: [0, metres], len: metres } });
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + ' ≠ ' + b);

test('a course id is stable, in 1–31, and the same place on the 2 m grid gives the same id', () => {
  const a = { x: 0, z: 0 }, b = { x: 300.4, z: -120.2 };
  const id = courseId(a, b);
  assert.ok(id >= 1 && id <= 31);
  assert.equal(courseId({ ...a }, { ...b }), id);
  assert.equal(courseId({ x: 0.9, z: -0.4 }, { x: 300.9, z: -120.9 }), id, 'within a grid square');
  assert.notEqual(courseId(a, b), courseId(a, { x: 300, z: 120 }), 'a different finish');
});

test('the heat clock: joining at least 5 s early takes the next 20 s mark, otherwise the one after', () => {
  assert.equal(HEAT_MS, 20000);
  assert.equal(nextHeat(0), 20000);
  assert.equal(nextHeat(10000), 20000);
  assert.equal(nextHeat(17000), 40000);
  assert.equal(nextHeat(40000), 60000);
});

test('a race waits at the start, runs on the wall clock, and finishes at the line', () => {
  const c = course({ x: 0, z: 0 }, { x: 100, z: 0 });
  const race = createRace(c, { now: 0 });
  assert.equal(race.phase, 'ready');
  assert.equal(race.startAt, 20000);
  near(race.remainingAt(15000), 5);
  assert.equal(race.update(19999, 0, 0), 'ready');
  assert.equal(race.update(20000, 0, 0), 'racing');
  assert.equal(race.update(20500, 50, 0), 'racing');
  assert.equal(race.update(26000, 92, 0), 'finished');
  near(race.result.time, 6);
  assert.equal(race.update(30000, 99, 0), 'finished', 'the finish is counted once');
});

test('progress along a course is measured by road, and a car behind the start clamps to 0', () => {
  const c = course({ x: 0, z: 0 }, { x: 100, z: 0 });
  near(progressOn(c, 50, 0).along, 50);
  near(progressOn(c, -20, 0).along, 0);
  near(progressOn(c, 30, 5).off, 5);
  near(progressOn(c, 30, 0).share, 0.3);
});

test('race times and countdowns read as m:ss.s and m:ss', () => {
  assert.equal(formatTime(0), '0:00.0');
  assert.equal(formatTime(6), '0:06.0');
  assert.equal(formatTime(59.96), '1:00.0');
  assert.equal(formatTime(83.44), '1:23.4');
  assert.equal(countdownText(7.2), '0:08');
  assert.equal(countdownText(62), '1:02');
});

test('the board puts finished racers first by time, then the rest by how far they got', () => {
  const board = standings([
    { name: 'a', done: false, along: 50 }, { name: 'b', done: true, time: 12 },
    { name: 'c', done: true, time: 10 }, { name: 'd', done: false, along: 90 }
  ]);
  assert.deepEqual(board.map(r => r.name), ['c', 'b', 'd', 'a']);
});

test('best times are kept per area and course, and only a faster run replaces one', () => {
  const c = course({ x: 1, z: 2 }, { x: 300, z: 400 });
  const key = courseKey(c);
  let bests = readBests({ area: { [key]: 80, bad: 'x' }, other: null });
  assert.equal(bestOf(bests, 'area', c), 80);
  let got = withBest(bests, 'area', c, 75);
  assert.ok(got.improved); assert.equal(got.best, 75);
  got = withBest(got.bests, 'area', c, 90);
  assert.ok(!got.improved); assert.equal(got.best, 75);
  assert.equal(bestOf(readBests(null), 'area', c), null);
});

test('planning races from the area stops is deterministic and gives measured road courses in range', () => {
  const roads = [
    street('Main Street', [[-450, 0], [450, 0]]), street('Second Street', [[-450, 150], [450, 150]]),
    street('Cross Road', [[0, -450], [0, 450]]), street('East Road', [[250, -450], [250, 450]])
  ];
  const { junctions } = prepareRoads(roads, 'right');
  const graph = laneGraph(roads, junctions, 500);
  const stops = deliveryNetwork(graph);
  const route = (a, b, h) => routeTo(graph, a.x, a.z, h, b.x, b.z);
  const seed = seedOf(48.8738, 2.295);
  const first = planRaces(stops, route, { seed, count: 3 });
  const second = planRaces(stops, route, { seed, count: 3 });
  assert.ok(first.length >= 1, 'a grid of streets has at least one sprint');
  assert.deepEqual(first.map(c => [c.id, c.metres, c.a.x, c.a.z, c.b.x, c.b.z]), second.map(c => [c.id, c.metres, c.a.x, c.a.z, c.b.x, c.b.z]));
  for (const c of first) {
    assert.ok(c.metres >= 500 && c.metres <= 2000, c.metres + ' m');
    assert.ok(c.route.pts.length > 1);
    assert.ok(c.id >= 1 && c.id <= 31);
    assert.ok(Math.hypot(c.a.x - c.b.x, c.a.z - c.b.z) > 200, 'the ends are apart');
    assert.ok(c.name && c.from !== undefined && c.to !== undefined);
  }
  if (first.length > 1) assert.ok(Math.hypot(first[0].a.x - first[1].a.x, first[0].a.z - first[1].a.z) >= 180, 'starts are spread');
  assert.deepEqual(planRaces([], route), []);
});
