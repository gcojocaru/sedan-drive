import test from 'node:test';
import assert from 'node:assert/strict';
import { nextArea, crossedEdge, edgePrompt, travelDelay } from '../area-travel.js';
import { regionAround, toLatLon } from '../area-tiles.js';

test('a collision reports the crossed side, including reverse travel and corners', () => {
  assert.equal(crossedEdge(500, -500), null); assert.equal(crossedEdge(799, 0, 800), null); assert.equal(crossedEdge(801, 0, 800), 'east');
  assert.deepEqual([[501, 0], [0, -501], [-501, 0], [0, 501], [-501, -502]].map(([x,z]) => crossedEdge(x,z)),
    ['east', 'north', 'west', 'south', 'north']);
});

test('crossing an edge: the next region keeps the car where it is on Earth, near its middle, sharing two squares', () => {
  for (const lat of [-68, 0, 44.427, 84]) {
    const r = regionAround(lat, 26.1), H = r.half;
    for (const [x, z] of [[-H - 1, 0.2 * H], [H + 1, 0.2 * H], [-0.05 * H, -H - 1], [-0.05 * H, H + 1]]) {
      const result = nextArea(r, { x, z, h: 1.1 }), next = regionAround(result.lat, result.lon), at = toLatLon(r, x, z), there = toLatLon(next, result.entry.x, result.entry.z);
      assert.ok(Math.abs(there.lat - at.lat) < 1e-9 && Math.abs(there.lon - at.lon) < 1e-9, 'the same spot');
      assert.ok(Math.abs(result.entry.x) < next.half * 0.6 && Math.abs(result.entry.z) < next.half * 0.6, 'near the middle');
      assert.equal(next.tiles.filter(t => r.tiles.some(u => u.x === t.x && u.y === t.y)).length, 2, 'two squares shared');
      assert.equal(result.entry.h, 1.1);
    }
  }
});

test('crossings stop at the map providers’ latitude and longitude limits', () => {
  assert.equal(nextArea({ lat: 84.6, lon: 0 }, { x: 0, z: -900 }), null);
  assert.equal(nextArea({ lat: 0, lon: 179.995 }, { x: 900, z: 0 }), null);
});

test('the cooldown counts down in whole seconds and expires at the deadline', () => {
  assert.equal(travelDelay(40_000,10_000),30);
  assert.equal(travelDelay(40_000,39_999),1);
  assert.equal(travelDelay(40_000,40_000),0);
  assert.equal(travelDelay(undefined,40_000),0);
});

test('staying suppresses repeat prompts at that edge until the car moves back inside', t => {
  const history = Object.getOwnPropertyDescriptor(globalThis, 'history');
  Object.defineProperty(globalThis, 'history', { configurable: true, value: { state: null } });
  t.after(() => history ? Object.defineProperty(globalThis, 'history', history) : delete globalThis.history);
  const dialog = new EventTarget();
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
  const stay = { focus() {} }, proceed = {};
  const trips = [];
  const prompt = edgePrompt({ dialog, title: {}, detail: {}, proceed, stay,
    destination: side => ({ side }), depart: trip => trips.push(trip.side) });
  t.after(() => dialog.close());
  prompt.offer('east');
  assert.ok(dialog.open);
  stay.onclick();
  prompt.move(495, 0);
  prompt.offer('east');
  assert.equal(dialog.open, false);
  prompt.move(475, 0);
  prompt.offer('east');
  assert.ok(dialog.open);
  proceed.onclick();
  proceed.onclick();
  assert.deepEqual(trips, ['east']);
});

test('a purchase elsewhere offers the crossing again, even at the edge', t => {
  const history = Object.getOwnPropertyDescriptor(globalThis, 'history');
  Object.defineProperty(globalThis, 'history', { configurable: true, value: { state: null } });
  t.after(() => history ? Object.defineProperty(globalThis, 'history', history) : delete globalThis.history);
  const dialog = new EventTarget(); dialog.showModal = () => { dialog.open = true; }; dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
  const stay = { focus() {} }, proceed = {};
  const prompt = edgePrompt({ dialog, title: {}, detail: {}, proceed, stay, destination: side => ({ side }), depart: () => {}, ready: () => true });
  t.after(() => dialog.close());
  prompt.offer('east'); assert.ok(dialog.open);
  stay.onclick(); prompt.offer('east');
  assert.equal(dialog.open, false, 'dismissed: the car is still at the edge, so nothing reopens it');
  prompt.refresh(); // (the squares ahead were bought while the dialog was away)
  prompt.offer('east'); assert.ok(dialog.open, 'offered again, and now the squares are yours so it is free to drive on');
  assert.equal(proceed.textContent, 'Drive on');
});

test('squares for sale: the dialog says so, and a purchase out of reach can\'t be clicked', t => {
  const history = Object.getOwnPropertyDescriptor(globalThis, 'history');
  Object.defineProperty(globalThis, 'history', { configurable: true, value: { state: null } });
  t.after(() => history ? Object.defineProperty(globalThis, 'history', history) : delete globalThis.history);
  const dialog = new EventTarget(); dialog.showModal = () => { dialog.open = true; }; dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
  const title = {}, detail = {}, proceed = {}, stay = { focus() {} }, trips = [];
  let cash = 50;
  const prompt = edgePrompt({ dialog, title, detail, proceed, stay, destination: side => ({ side, cost: 130 }), depart: trip => trips.push(trip.side), ready: () => true,
    describe: tg => ({ title: 'For sale', detail: '$' + tg.cost, label: 'Buy for $' + tg.cost, enabled: tg.cost <= cash }) });
  t.after(() => dialog.close());
  prompt.offer('east');
  assert.equal(title.textContent, 'For sale'); assert.equal(proceed.textContent, 'Buy for $130'); assert.ok(proceed.disabled);
  proceed.onclick(); assert.deepEqual(trips, [], 'not with $50');
  stay.onclick(); prompt.move(0, 0); cash = 200; prompt.offer('east');
  assert.ok(!proceed.disabled); proceed.onclick(); assert.deepEqual(trips, ['east']);
});
