import test from 'node:test';
import assert from 'node:assert/strict';
import { planRaces, createRace, progressOn, crossingFraction, finishGate, gridSlot, startSlot, seedOf, courseId, formatTime, countdownText, standings, routePose, readBests, bestOf, withBest, courseKey, inviteCode, inviteUrl, readInvite, COUNTDOWN_MS } from '../race.js';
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

test('a race waits at the line until the driver starts, runs a 3-2-1, then finishes at the line', () => {
  const c = course({ x: 0, z: 0 }, { x: 100, z: 0 });
  const race = createRace(c);
  assert.equal(race.phase, 'ready');
  assert.equal(race.started, false);
  assert.equal(race.startAt, null);
  assert.equal(race.update(1000, 0, 0), 'ready');
  assert.equal(race.start(1000), true);
  assert.equal(race.phase, 'countdown');
  assert.equal(race.started, true);
  assert.equal(COUNTDOWN_MS, 3000);
  assert.equal(race.startAt, 4000);
  near(race.remainingAt(2500), 1.5);
  assert.equal(race.update(3999, 0, 0), 'countdown');
  assert.equal(race.update(4000, 0, 0), 'racing');
  assert.equal(race.update(4500, 50, 0), 'racing');
  assert.equal(race.update(5000, 100, 0), 'finished');
  near(race.result.time, 1);
  assert.equal(race.update(5500, 99, 0), 'finished', 'the finish is counted once');
  assert.equal(race.start(6000), false, 'a started race cannot be started again');
});

test('a friend joining a race already under way starts at once, without a countdown', () => {
  const race = createRace(course({ x: 0, z: 0 }, { x: 100, z: 0 }));
  assert.equal(race.start(1000, false), true);
  assert.equal(race.phase, 'racing');
  assert.equal(race.startAt, 1000);
  assert.equal(race.update(1500, 50, 0), 'racing');
});

test('a race invite carries both ends there and back, and refuses junk', () => {
  const c = course({ x: -12.3456, z: 100.2, h: 1.234 }, { x: 300, z: -40.4, h: -2.2 });
  const got = readInvite(inviteCode(c));
  near(got.a.x, c.a.x, 0.001); near(got.a.z, c.a.z, 0.001); near(got.a.h, c.a.h, 0.001);
  near(got.b.x, c.b.x, 0.001); near(got.b.z, c.b.z, 0.001); near(got.b.h, c.b.h, 0.001);
  const url = new URL(inviteUrl('https://example.test/Drive%20Real%20Map.html?autostart=1#48.87,2.29|Paris', c, 'Alice'));
  assert.equal(url.searchParams.get('race'), inviteCode(c));
  assert.equal(url.searchParams.get('host'), 'Alice');
  assert.equal(url.searchParams.get('autostart'), null);
  assert.equal(url.hash, '#48.87,2.29|Paris');
  assert.equal(readInvite(''), null);
  assert.equal(readInvite('1,2,3'), null);
  assert.equal(readInvite('1,2,3,4,5,NaN'), null);
  assert.equal(readInvite(null), null);
});

test('only a forward crossing inside the gate counts, including between samples', () => {
  const c = course({ x: 0, z: 0 }, { x: 100, z: 0 });
  const gate = finishGate(c);
  assert.equal(crossingFraction(gate, 90, 40, 110, 40), null);
  assert.equal(crossingFraction(gate, 110, 0, 90, 0), null);
  assert.equal(crossingFraction(gate, 100, -8, 100, 8), null);
  assert.equal(crossingFraction(gate, 70, 9, 130, 9), 0.5);
  const r = createRace(c);
  r.start(0, false);
  assert.equal(r.update(100, 130, 0), 'racing');
  r.update(200, 70, 0);
  assert.equal(r.update(400, 130, 0), 'finished');
  near(r.result.time, 0.3);
});

test('shared races honor only the scheduled GO and the authoritative finish', () => {
  const c = course({ x: 0, z: 0 }, { x: 100, z: 0 });
  const r = createRace(c, {shared: true});
  assert.equal(r.start(0), false);
  assert.ok(r.schedule(5000));
  assert.equal(r.update(4999, 0, 0), 'countdown');
  r.update(5000, 0, 0);
  assert.equal(r.update(6000, 120, 0), 'racing');
  assert.ok(r.finish(1.2));
  assert.equal(r.finish(2), false);
  near(r.result.time, 1.2);
  assert.equal(new Set(Array.from({length: 6}, (_, i) => {
    const p = gridSlot(c, i);
    return p.x + ',' + p.z;
  })).size, 6);
});

test('start slots keep two drivers from sitting inside one another', () => {
  const c = course({ x: 0, z: 0 }, { x: 100, z: 0 });
  const a = startSlot(c, 'HostTest'), b = startSlot(c, 'FriendTest');
  assert.notDeepEqual([a.x, a.z], [b.x, b.z]);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 4.6, 'at least a car length apart');
  assert.deepEqual([a.x, a.z], [startSlot(c, 'HostTest').x, startSlot(c, 'HostTest').z]);
  for (const s of [a, b]) assert.ok(Math.hypot(s.x - c.a.x, s.z - c.a.z) <= 8, 'within the start line');
});

test('progress along a course is measured by road, and a car behind the start clamps to 0', () => {
  const c = course({ x: 0, z: 0 }, { x: 100, z: 0 });
  near(progressOn(c, 50, 0).along, 50);
  near(progressOn(c, -20, 0).along, 0);
  near(progressOn(c, 30, 5).off, 5);
  near(progressOn(c, 30, 0).share, 0.3);
});

test('R in a race puts the car back on the route where it left it, facing along it, short of the finish', () => {
  const c = { ...course({ x: 0, z: 0 }, { x: 100, z: -100 }, 200), route: { pts: [[0, 0], [100, 0], [100, -100]], cum: [0, 100, 200], len: 200 } };
  const p = routePose(c, 40, 7); near(p.x, 40); near(p.z, 0); near(p.h, 0); near(p.along, 40); // off the road beside the first leg
  const q = routePose(c, 108, -50); near(q.x, 100); near(q.z, -50); near(q.h, Math.PI / 2); // the second leg runs -z: heading +90°
  near(routePose(c, 40, 7, 15).x, 25, 1e-6); // stepped back behind something in the way
  near(routePose(c, -30, 2, 15).along, 0); // never behind the start
  const end = routePose(c, 100, -120); near(end.along, 190); near(end.z, -90); // never past the gate
  assert.equal(crossingFraction(finishGate(c), end.x, end.z, end.x, end.z - 0.5), null, 'the gate is still ahead, not crossed');
  assert.notEqual(crossingFraction(finishGate(c), end.x, end.z, end.x, end.z - 12), null);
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
