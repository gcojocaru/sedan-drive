import test from 'node:test';
import assert from 'node:assert/strict';
import { createRace } from '../race.js';
import { ghostKey, ghostRecorder, ghostAt, saveGhost, loadGhost, soloSplits, GHOSTS } from '../race-ghost.js';

const course = {id: 2, a: {x:0, z:0}, b: {x:100, z:0}, metres:100,
  route:{pts:[[0,0],[100,0]], cum:[0,100]}};

function finishAt(seconds) {
  const run = ghostRecorder(course);
  run.sample(0, 0, 0, 3, 0);
  return run.sample(seconds, 100, 0, 8, 0, seconds);
}

test('solo replay starts at GO and shares the interpolated finish with the race clock', () => {
  const race = createRace(course), recorder = ghostRecorder(course);
  race.start(1000, false);
  recorder.sample(0,0,0,4,3.1);
  for (const [time, x, y] of [[0,0,4], [1,30,5], [2,55,6], [4,110,7]]) {
    race.update(1000 + time * 1000, x, 0);
    const run = recorder.sample(time, x, 0, y, -3.1, race.result?.time);
    if (run) {
      assert.equal(run.time, race.result.time);
      assert.equal(run.split, 1.8);
      assert.equal(ghostAt(run, run.time)[1], 100);
      assert.ok(ghostAt(run, 0.5)[4] > 3.1, 'turn across the angle wrap');
      assert.equal(ghostAt(run, 0.5)[3], 4.5);
      assert.equal(ghostAt(run, run.time + 0.01), null);
    }
  }
  assert.equal(race.phase, 'finished');
});

test('only crossing the road halfway in the driving direction sets the split', () => {
  const run = ghostRecorder(course);
  for (const [t,x,z] of [[0,10,100],[1,80,100],[2,80,0],[3,40,0]]) run.sample(t,x,z,0,0);
  assert.equal(run.split, null);
  run.sample(4,60,0,0,0);
  assert.equal(run.split, 3.5);
  run.sample(5,10,0,0,0); run.sample(6,60,0,0,0);
  assert.equal(run.split, 3.5);
});

test('long runs retain the start, finish and monotonic samples within the storage budget', () => {
  const r = ghostRecorder(course);
  for (let i = 0; i < 12000; i++) r.sample(i/5, i/120, 0, 0, 0);
  const run = r.sample(2400,100,0,0,0,2400);
  assert.ok(run.samples.length <= 2048);
  assert.equal(run.samples[0][0], 0);
  assert.equal(run.samples.at(-1)[0], 2400);
  assert.ok(Math.abs(ghostAt(run, 1000)[1] - 1000/24) < 0.002);
});

test('each route keeps its fastest completed recording and tolerates damaged stored data', t => {
  const data = new Map();
  globalThis.localStorage = {getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v)};
  t.after(() => { delete globalThis.localStorage; });
  const key = ghostKey('here',course);
  const other = ghostKey('here',{...course, route:{pts:[[0,0],[50,10],[100,0]]}});
  assert.notEqual(key, ghostKey('elsewhere',course));
  assert.notEqual(key, other);
  data.set(key, '{"time":1,"samples":[]}');
  assert.equal(loadGhost(key), null);
  saveGhost(key, finishAt(20)); saveGhost(key, finishAt(21)); saveGhost(key, finishAt(18));
  saveGhost(other, finishAt(15)); // load the original from storage on the next read
  assert.equal(loadGhost(key).time, 18);
  assert.equal(loadGhost(other).time, 15);
});

test('only the newest ghosts are kept, so they never fill the storage the sign-in needs', async t => {
  const data = new Map();
  globalThis.localStorage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: k => data.delete(k),
    key: i => [...data.keys()][i] ?? null, get length() { return data.size; } };
  t.after(() => { delete globalThis.localStorage; });
  data.set('sedan-profile-session-v1', '{"refresh":"r"}');
  let now = 1000; t.mock.method(Date, 'now', () => now++);
  const keys = Array.from({ length: GHOSTS + 5 }, (_, i) => ghostKey('area' + i, course));
  for (const k of keys) { saveGhost(k, finishAt(20)); await new Promise(r => setTimeout(r, 1)); } // (navigator.locks writes later)
  const kept = [...data.keys()].filter(k => k.startsWith('sedan-race-ghost-v1:'));
  assert.deepEqual(kept.sort(), keys.slice(5).sort());
  assert.equal(data.get('sedan-profile-session-v1'), '{"refresh":"r"}');
});

test('solo results compare each half with the ghost at GO and keep the finish gap if a split was missed', () => {
  const ghost = {time: 25, split: 10};
  assert.deepEqual(soloSplits(24, 12, ghost), [
    {label: 'First half', time: 12, gap: 2},
    {label: 'Second half', time: 12, gap: -3},
    {label: 'Finish', time: 24, gap: -1}
  ]);
  assert.deepEqual(soloSplits(24, null, ghost), [{label:'Finish', time:24, gap:-1}]);
  assert.deepEqual(soloSplits(24, 12, {...ghost, split:null}).map(r => r.gap), [null, null, -1]);
  assert.deepEqual(soloSplits(24, 12, null).map(r => r.gap), [null, null]);
  assert.deepEqual(soloSplits(24, null, null), []);
});
