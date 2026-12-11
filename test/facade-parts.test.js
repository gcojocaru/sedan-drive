import test from 'node:test';
import assert from 'node:assert/strict';
import { facadeParts, facadePlan, buildingAge, weathering, WEATHER_PATTERN, WEATHER_CAP, SILL, SLAB } from '../facade-parts.js';
import { FACADE, FACADES, bayCoords, floorGrid, regionOf } from '../building-fronts.js';

const ring = [[0, 0], [20, 0], [20, 12], [0, 12]]; // counter-clockwise: k = 1 puts (dz, −dx) outwards
const parts = (style, { country = 'FR', h = 18, party = [], rnd = () => 0.1, v0 = 0, y0 = 0, r = ring } = {}) => {
  const { floors, floorH } = floorGrid(style, h, y0, 0);
  return { floorH, floors, ...facadeParts({ ring: r, k: 1, party, U: bayCoords(r, FACADES[style][2], 0), style, region: regionOf(country), y0, v0, top: v0 + floors, floorH, rnd }) };
};
const count = (boxes, kind) => boxes.filter(b => b.kind === kind).length;

test('a Parisian block: continuous balconies on the second storey and the one under the eaves, railings at the windows between', () => {
  const { boxes, rails, floorH, floors } = parts(FACADE.classic);
  const slabs = boxes.filter(b => b.kind === 'slab'), levels = [...new Set(slabs.map(b => Math.round((b.y + SLAB.h) / floorH)))].sort();
  assert.deepEqual(levels, [2, floors - 1]);
  assert.equal(slabs.length, 2 * 4, 'one along each of the four walls on each of the two storeys');
  assert.ok(count(boxes, 'ledge') > 0 && count(boxes, 'sill') > 0);
  assert.ok(boxes.filter(b => b.kind === 'ledge').every(b => b.y > 2 * floorH), 'balconettes from the third storey up, between the balconies');
  assert.ok(rails.length > count(boxes, 'ledge'), 'a railing at each balconette and round each balcony');
  for (const b of slabs) assert.ok(b.w <= 20 && b.w > 10, 'a balcony runs along the front, inside its corners');
});

test('parts stand out from the wall, never in it, and lie along it', () => {
  const { boxes, rails } = parts(FACADE.classic);
  for (const b of boxes) {
    assert.ok(Math.abs(b.ux * b.nx + b.uz * b.nz) < 1e-9 && Math.abs(Math.hypot(b.nx, b.nz) - 1) < 1e-9);
    // the middle of its foot, half its depth out from the wall's line, outside the footprint
    const out = b.x < 0 || b.x > 20 || b.z < 0 || b.z > 12; assert.ok(out, `${b.kind} at ${b.x}, ${b.z}`);
  }
  for (const r of rails) assert.ok(r.h > 0 && r.w > 0);
});

test('party walls get nothing; a wall too short for a whole window gets nothing', () => {
  const all = parts(FACADE.house), shared = parts(FACADE.house, { party: [true, false, true, false] });
  assert.ok(shared.boxes.length < all.boxes.length);
  assert.ok(shared.boxes.length && shared.boxes.every(b => b.x < 0 || b.x > 20), 'only on the two walls not shared (x = 0 and 20)');
  const tiny = parts(FACADE.house, { r: [[0, 0], [1.2, 0], [1.2, 1.2], [0, 1.2]] });
  assert.equal(tiny.boxes.length, 0);
});

test('a sill under every window of a house, one per window per storey', () => {
  const { boxes, floors } = parts(FACADE.house, { country: 'GB', h: 6 }), sills = boxes.filter(b => b.kind === 'sill');
  const perStorey = sills.filter(b => b.y < 3).length;
  assert.equal(sills.length, perStorey * floors);
  assert.ok(sills.every(b => b.h === SILL.h && b.d === SILL.d));
  assert.equal(count(boxes, 'shutter'), 0, 'no shutters in Britain');
});

test('shutters on a French house only where the bay has room beside the window', () => {
  const { boxes } = parts(FACADE.house, { h: 6 }), sh = boxes.filter(b => b.kind === 'shutter');
  assert.equal(sh.length, 2 * count(boxes, 'sill'), 'a pair at every window');
  assert.ok(sh.every(b => b.tone >= 0 && b.tone < 4));
  assert.equal(parts(FACADE.house, { h: 6, rnd: () => 0.9 }).boxes.filter(b => b.kind === 'shutter').length, 0, 'not every house has them');
});

test('panel blocks: a concrete balcony in front of each loggia, from the first storey up; office and glass walls stay flat', () => {
  const { boxes, floorH } = parts(FACADE.panel, { country: 'PL', h: 30 });
  assert.ok(count(boxes, 'parapet') === 3 * count(boxes, 'slab') && count(boxes, 'slab') > 0, 'a front and two sides to each');
  assert.ok(boxes.every(b => b.y > floorH - 0.5));
  for (const s of [FACADE.office, FACADE.glass, FACADE.industrial, FACADE.blank]) { const p = parts(s); assert.equal(p.boxes.length + p.rails.length, 0, FACADES[s][0]); }
});

test('Mediterranean blocks: a small balcony at each upper window', () => {
  const { boxes, rails } = parts(FACADE.classic, { country: 'ES' });
  assert.ok(count(boxes, 'slab') > 8 && rails.length === 3 * count(boxes, 'slab'));
});

test('the facade plan is the choice facadeParts lays out, from the same random', () => {
  const seq = () => { let s = 9; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
  for (const [country, style] of [['FR', FACADE.classic], ['IT', FACADE.classic], ['FR', FACADE.house], ['DE', FACADE.panel]]) {
    const plan = facadePlan(style, regionOf(country), 6, 0, seq()), { boxes, rails } = parts(style, { country, rnd: seq() });
    assert.equal(plan.haussmann, count(boxes, 'slab') > 0 && style === FACADE.classic && country === 'FR', country + ' Haussmann');
    if (plan.loggias) assert.ok(count(boxes, 'parapet') > 0); else assert.equal(count(boxes, 'parapet'), 0);
    if (!plan.shutters) assert.equal(count(boxes, 'shutter'), 0);
    if (plan.smallBalconies) assert.ok(rails.length > 0);
  }
  assert.equal(facadePlan(FACADE.office, regionOf('FR'), 6), null, 'no windows, no plan');
});

test('weathering packs the pattern, the wall top and the age into one number', () => {
  const plan = facadePlan(FACADE.classic, regionOf('FR'), 7, 0, () => 0.1);
  const w = weathering(plan, WEATHER_CAP.cornice, 0.6);
  assert.equal(Math.floor(w) % 4, WEATHER_PATTERN.haussmann); assert.equal(Math.floor(Math.floor(w) / 4), WEATHER_CAP.cornice);
  assert.ok(Math.abs(w % 1 - 0.6) < 1e-9);
  assert.equal(Math.floor(weathering(null, WEATHER_CAP.eaves, 1)), 4 * WEATHER_CAP.eaves, 'no plan: sills; the age stays under 1');
  assert.ok(weathering(null, 0, 1) % 1 < 1 && weathering(null, 0, 1) > 0.9);
  assert.equal(Math.floor(weathering(facadePlan(FACADE.panel, regionOf('DE'), 9, 0, () => 0.1), 0, 0)), WEATHER_PATTERN.loggias);
  assert.equal(Math.floor(weathering(facadePlan(FACADE.classic, regionOf('IT'), 5, 0, () => 0.1), 0, 0)), WEATHER_PATTERN.balconies);
});

test('a building weathers with its mapped age, else by chance', () => {
  assert.equal(buildingAge({ start_date: '1866' }, () => 0, 2026), 1);
  assert.equal(buildingAge({ start_date: '1996-05' }, () => 0, 2026), 0.25);
  assert.equal(buildingAge({ start_date: '2024' }, () => 0, 2026), 0.1, 'new buildings keep a little');
  assert.equal(buildingAge({ start_date: 'C19' }, () => 0, 2026), 1);
  assert.equal(buildingAge({ start_date: 'C20' }, () => 0, 2026), Math.min(1, (2026 - 1950) / 120));
  assert.equal(buildingAge({}, () => 0), 0.35); assert.equal(buildingAge({ start_date: 'soon' }, () => 1), 1);
});
