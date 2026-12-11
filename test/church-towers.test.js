import test from 'node:test';
import assert from 'node:assert/strict';
import { isChurch, isBellTower, roofFor, churchTower, churchTowers } from '../church-towers.js';
import { inPoly } from '../geom.js';

const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
const mid = r => [r.slice(0, -1).reduce((s, p) => s + p[0], 0) / (r.length - 1), r.slice(0, -1).reduce((s, p) => s + p[1], 0) / (r.length - 1)];

test('churches and bell towers by their tags', () => {
  assert.ok(isChurch({ building: 'church' }) && isChurch({ building: 'yes', amenity: 'place_of_worship', religion: 'christian' }));
  assert.ok(!isChurch({ building: 'yes', amenity: 'place_of_worship', religion: 'muslim' }) && !isChurch({ amenity: 'place_of_worship', religion: 'christian' }));
  assert.ok(isBellTower({ building: 'bell_tower' }) && isBellTower({ 'building:part': 'yes', 'tower:type': 'bell_tower' }));
  assert.ok(isBellTower({ 'building:part': 'tower' }, { building: 'cathedral' }));
  assert.ok(!isBellTower({ 'building:part': 'tower' }, { building: 'office' }) && !isBellTower({ 'building:part': 'tower' }));
});

test('the roof a church or bell tower gets when the map has none', () => {
  assert.deepEqual(roofFor({ building: 'church' }, null, 'FR'), { shape: 'gabled' });
  assert.equal(roofFor({ building: 'church', 'roof:shape': 'hipped' }, null, 'FR'), null);
  assert.equal(roofFor({ building: 'office' }, null, 'FR'), null);
  const spire = roofFor({ building: 'bell_tower' }, null, 'FR');
  assert.equal(spire.shape, 'pyramidal'); assert.ok(spire.k >= 5 && spire.tower && ['slate', 'copper', 'zinc'].includes(spire.material));
  assert.deepEqual(roofFor({ building: 'bell_tower' }, null, 'RU'), { tower: true, shape: 'onion' });
  const low = roofFor({ building: 'campanile' }, null, 'IT'); assert.equal(low.shape, 'pyramidal'); assert.ok(low.k <= 1.5);
  assert.ok(!roofFor({ building: 'bell_tower', 'roof:shape': 'pyramidal' }, null, 'GB').shape && roofFor({ building: 'bell_tower', 'roof:shape': 'pyramidal' }, null, 'GB').k >= 5);
  assert.deepEqual(roofFor({ building: 'bell_tower', 'roof:shape': 'flat' }, null, 'GB'), { tower: true });
  assert.deepEqual(roofFor({ 'building:part': 'tower' }, { building: 'church' }, 'DE', true), { tower: true }); // a spire is mapped on top
});

test('a tower for a church mapped as one outline', () => {
  const nave = rect(-20, -7, 20, 7), tw = churchTower(nave, { building: 'church' });
  assert.ok(tw && tw.ring.every(p => inPoly(p[0], p[1], nave)), 'inside the outline');
  assert.ok(mid([...tw.ring, tw.ring[0]])[0] < -10, 'at the west end');
  assert.ok(tw.top >= 30 && tw.top <= 90 && tw.nave === null);
  const tall = churchTower(nave, { building: 'church', height: '60' });
  assert.equal(tall.top, 60); assert.ok(tall.nave >= 10 && tall.nave <= 25, 'the height tag was the spire');
  assert.equal(churchTower(rect(0, 0, 8, 6), { building: 'chapel' }), null, 'too small');
  assert.equal(churchTower(rect(0, 0, 20, 18), { building: 'church' }), null, 'no end to put it at');
  const L = [[0, 0], [40, 0], [40, 14], [6, 14], [6, 30], [0, 30], [0, 0]]; // the west end is too narrow, so the east end
  const east = churchTower(L, { building: 'church' }); assert.ok(east === null || east.ring.every(p => inPoly(p[0], p[1], L)));
});

test('churchTowers adds towers only where none is mapped', () => {
  const inner = mid;
  const a = { kind: 'building', id: 1, outer: rect(-20, -7, 20, 7), holes: [], t: { building: 'church', height: '50' } };
  const b = { kind: 'building', id: 2, outer: rect(100, -7, 140, 7), holes: [], t: { building: 'church' } };
  const bell = { kind: 'building', id: 3, outer: rect(141, -3, 147, 3), holes: [], t: { building: 'bell_tower' } };
  const c = { kind: 'building', id: 4, outer: rect(300, -7, 340, 7), holes: [], t: { building: 'church' } }, part = { kind: 'part', id: 5, outer: rect(302, -5, 310, 5), holes: [], t: { 'building:part': 'tower', height: '40' } };
  const parentOutline = new Map([[part, c]]), hidden = new Set([c]);
  const { roofs, towers, nave } = churchTowers([a, b, bell, c, part], hidden, parentOutline, 'FR', inner);
  assert.equal(towers.length, 1, 'only the church without a mapped tower');
  assert.equal(parentOutline.get(towers[0]), a); assert.equal(towers[0].t.height, '50'); assert.ok(nave.get(a) < 50);
  assert.equal(roofs.get(towers[0]).shape, 'pyramidal'); assert.equal(roofs.get(a).shape, 'gabled');
  assert.equal(roofs.get(part).shape, 'pyramidal', 'a mapped tower part gets its spire'); assert.ok(roofs.get(bell).tower);
});
