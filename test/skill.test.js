import test from 'node:test';
import assert from 'node:assert/strict';
import { comboTracker, comboPay, nearPoints, MAX_PAY, WINDOW } from '../skill.js';
import { step } from '../drive-core.js';

const dt = 1 / 60;
const car = (x, z, h, v, slip = 0) => ({ pos: { x, z }, h, v, slip });
// run the tracker for s seconds with the player going +x at v and the cars moving along their headings
function run(tr, s, me, cars = [], ctx = {}, each) {
  const out = [];
  for (let i = 0; i < s / dt; i++) {
    me.pos.x += Math.cos(me.h) * me.v * dt; me.pos.z -= Math.sin(me.h) * me.v * dt;
    for (const c of cars) { c.x += Math.cos(c.h) * c.v * dt; c.z -= Math.sin(c.h) * c.v * dt; }
    each?.(me, i);
    const r = tr.step(dt, me, cars, ctx); if (r) out.push(r);
  }
  return out;
}

test('an oncoming car passed close at speed is a near miss, banked once the combo runs out', () => {
  const tr = comboTracker({ budget: 15 }), me = car(0, 0, 0, 15), other = { x: 40, z: -2.4, h: Math.PI, v: 10 };
  assert.deepEqual(run(tr, 1.8, me, [other]), []);
  assert.equal(tr.combo.kind, 'near'); assert.equal(tr.combo.label, 'NEAR MISS');
  const [r] = run(tr, WINDOW + 0.2, me, [other]);
  assert.ok(r.banked.points >= 100, 'scored: ' + r.banked.points);
  assert.equal(r.banked.pay, Math.floor(r.banked.points / 100));
  assert.equal(tr.combo, null);
});

test('a car passed wide, slowly, or another player\'s car is no near miss', () => {
  for (const [lat, ov, human] of [[4, -10, false], [-2.4, 13, false], [-2.4, -10, true]]) {
    const tr = comboTracker(), me = car(0, 0, 0, 15), other = { x: 40, z: lat, h: ov < 0 ? Math.PI : 0, v: Math.abs(ov), human };
    run(tr, 4, me, [other]); assert.equal(tr.combo, null, `lateral ${lat}, speed ${ov}, human ${human}`);
  }
});

test('a crash, scrape, red light or pedestrian loses the combo and pays nothing', () => {
  const tr = comboTracker(), me = car(0, 0, 0, 15), other = { x: 40, z: -2.4, h: Math.PI, v: 10 };
  run(tr, 1.8, me, [other]); assert.ok(tr.combo);
  const [r] = run(tr, 0.1, me, [], { foul: 'Red light' });
  assert.equal(r.lost, 'Red light'); assert.ok(r.points > 0); assert.equal(r.banked, undefined);
});

test('in a race or with a passenger nothing counts', () => {
  const tr = comboTracker(), me = car(0, 0, 0, 15), other = { x: 40, z: -2.4, h: Math.PI, v: 10 };
  assert.deepEqual(run(tr, 4, me, [other], { on: false }), []); assert.equal(tr.combo, null);
});

test('a handbrake drift builds a drift combo, only for its first seconds', () => {
  const tr = comboTracker(), st = { pos: { x: 0, z: 0 }, h: 0, v: 60 / 3.6, steer: 0, spin: 0, roll: 0, pitch: 0 }, surf = { vmax: 42, drag: 0.02, rough: false };
  const drive = (s, k) => { for (let i = 0; i < s / dt; i++) { step(st, k, dt, surf, { power: 7.4, idle: 0.5, vtop: 50 }); const r = tr.step(dt, st, [], { road: true }); if (r) return r; } return null; };
  drive(0.5, { lf: true, hb: true }); drive(1.5, { lf: true, up: true });
  assert.equal(tr.combo.kind, 'drift'); assert.match(tr.combo.label, /^DRIFT \d+°$/);
  const early = tr.combo.points; assert.ok(early > 40, 'points while drifting: ' + early);
  const r = drive(30, { lf: true, up: true }); // (held round and round: the drift stops scoring after DRIFT_CAP, then banks)
  assert.ok(r?.banked, 'a capped drift runs the combo out'); assert.ok(r.banked.points < 600, 'capped: ' + r.banked.points);
});

test('a hard, tidy turn is a clean corner; with the handbrake or sliding it is not', () => {
  const corner = ctx => { const tr = comboTracker(), me = car(0, 0, 0, 10); run(tr, 1, me, [], ctx, m => { m.h += 1.2 * dt; }); run(tr, 0.5, me, [], ctx); return tr.combo; };
  const c = corner({ road: true });
  assert.equal(c?.kind, 'corner'); assert.equal(c.label, 'CLEAN CORNER');
  assert.equal(corner({ road: true, hb: true }), null);
  assert.equal(comboTracker().combo, null);
});

test('a jump (a reset or crossing) drops the combo without paying', () => {
  const tr = comboTracker(), me = car(0, 0, 0, 15), other = { x: 40, z: -2.4, h: Math.PI, v: 10 };
  run(tr, 1.8, me, [other]); assert.ok(tr.combo);
  me.pos.x += 50; assert.equal(tr.step(dt, me, []), null); assert.equal(tr.combo, null);
});

test('pay: a dollar a hundred points, at most $15 a combo, and no more than the pocket holds', () => {
  assert.equal(comboPay(1240, 15), 12); assert.equal(comboPay(99999, 15), MAX_PAY); assert.equal(comboPay(1240, 4.7), 4); assert.equal(comboPay(50, 15), 0);
  assert.ok(nearPoints(0.2, 20, true) > nearPoints(1, 12, false));
  const tr = comboTracker({ budget: 0 }); run(tr, 60, car(0, 0, 0, 15)); assert.ok(Math.abs(tr.budget - 4) < 0.01, 'the pocket refills a dollar every 15 s: ' + tr.budget);
});
