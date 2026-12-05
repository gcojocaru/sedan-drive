import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bridgeDecks } from '../bridge-decks.js';

test('a split crossing clears level water and rejoins the road at both ends', () => {
  const ways = [[[-60,0],[0,0]],[[0,0],[60,0]]].map(g => ({t:{bridge:'yes'},hw:5,g}));
  const deck = bridgeDecks(ways, () => -3, x => Math.abs(x)<55 ? 2 : null);
  for(let x=-55;x<=55;x+=0.5) assert.ok(deck.height(x,4)>=6);
  assert.equal(deck.height(180,0),-3);
  assert.equal(deck.height(0,20),-3);
  assert.ok(deck.height(70,0)>deck.height(80,0));
  assert.equal(bridgeDecks(ways,()=>7,()=>null).active,false);
});

test('the cross street and its verge rise together, without a ridge at the bridge width', () => {
  const road = {t:{bridge:'yes'},hw:5,walk:true,g:[[-45,0],[45,0]]};
  const deck = bridgeDecks([road],()=>0, x=>Math.abs(x)<42 ? 0 : null);
  let prev = deck.height(48,0);
  for (let z=1;z<90;z++) {
    const y = deck.height(48,z);
    assert.equal(deck.banks.height(48,z),y);
    assert.ok(Math.abs(prev-y)<0.16);
    prev=y;
  }
  assert.equal(deck.banks.height(0,0),0);
});

test('a region wider than 640 m keeps its far bridges and lays its far ground on the terrain grid', () => {
  const road = {t:{bridge:'yes'},hw:5,g:[[860,0],[940,0]]};
  const deck = bridgeDecks([road], () => 0, x => Math.abs(x-900)<35 ? 0 : null, 1152);
  assert.ok(deck.active && deck.extent === 1152 && deck.banks.extent === 1152);
  assert.ok(deck.height(900,0) >= 4);
  assert.equal(bridgeDecks([road], () => 0, x => Math.abs(x-900)<35 ? 0 : null).active, false); // (the old 640 m grid lost it)
});

import { dryDecks, onLevel } from '../bridge-decks.js';
// a valley 20 m deep along x = 0, a viaduct across it mapped in two pieces, and a street along the valley floor under it
const valley = (x) => -20 * Math.max(0, 1 - Math.abs(x) / 150);
test('a viaduct over a valley is one straight deck from rim to rim, mapped in pieces or not', () => {
  const ways = [{ t: { bridge: 'viaduct' }, hw: 6, g: [[-160, 0], [-40, 0], [0, 0]] }, { t: { bridge: 'viaduct' }, hw: 6, g: [[160, 0], [0, 0]] }];
  const d = dryDecks(ways, valley);
  assert.ok(d.active && d.crossings.length === 1);
  for (const x of [-120, -30, 0, 70, 140]) assert.ok(Math.abs(d.top(x, 3) - 0) < 1e-9); // (both rims are at 0)
  assert.equal(d.top(0, 30), null); // off the deck: the valley floor
  assert.equal(d.top(-158, 0), null); // at its end it meets the ground
});

test('the deck carries what drives onto it and the street under it keeps its own level', () => {
  const d = dryDecks([{ t: { bridge: 'yes' }, hw: 6, g: [[-160, 0], [160, 0]] }], valley), height = onLevel(valley, d.top);
  assert.equal(height(0, 0), -20); // no level given: the ground (buildings, trees)
  let y = valley(-170); // drive along the deck from the west rim
  for (let x = -170; x <= 170; x += 2) { const n = height(x, 0, y); assert.ok(Math.abs(n - y) < 0.5); y = n; }
  y = valley(0) ; for (let z = -40; z <= 40; z += 2) y = height(0, z, y); // the street under it, crossing beneath
  assert.equal(y, -20);
});

test('a bridge over a level street or one bridgeDecks lifted is not a second level', () => {
  const span = { t: { bridge: 'yes' }, hw: 5, g: [[-20, 0], [20, 0]] };
  assert.equal(dryDecks([span], () => 3).active, false);
  assert.equal(dryDecks([{ ...span, g: [[-160, 0], [160, 0]] }], valley, new Set()).active, true);
  const lifted = { ...span, g: [[-160, 0], [160, 0]] };
  assert.equal(dryDecks([lifted], valley, new Set([lifted])).active, false);
});

test('a viaduct over a valley with a stream in it is a second level, not a valley filled up to the deck', () => {
  const road = { t: { bridge: 'viaduct' }, hw: 6, g: [[-160, 0], [160, 0]] }, stream = (x) => Math.abs(x) < 2 ? valley(0) : null;
  const wet = bridgeDecks([road], valley, stream);
  assert.equal(wet.active, false); // the land round it stays where it is
  assert.ok(dryDecks([road], valley, new Set(wet.crossings.map(c => c.road))).top(0, 0) > -1);
  const low = { t: { bridge: 'yes' }, hw: 5, g: [[-30, 0], [30, 0]] }; // a town bridge just over its river still lifts its banks
  assert.ok(bridgeDecks([low], () => 0, x => Math.abs(x) < 20 ? -1 : null).active);
});

test('a deck clears the street that runs under it, though the smoothed ground barely dips there', () => {
  const dip = (x) => -2 * Math.max(0, 1 - Math.abs(x - 60) / 80); // a shallow dip at x = 60 (the real one is deeper)
  const bridge = { t: { bridge: 'yes' }, hw: 6, g: [[-150, 0], [150, 0]] }, street = { g: [[60, -40], [60, 40]], clear: 5 };
  const d = dryDecks([bridge], dip, new Set(), [street]), height = onLevel(dip, d.top);
  assert.ok(d.top(60, 0) - dip(60) >= 5 - 1e-9); // the street fits under it
  let y = dip(-150); for (let x = -150; x <= 150; x += 1) { const n = height(x, 0, y); assert.ok(Math.abs(n - y) <= 0.08 + 1e-9); y = n; } // no steeper than 8%
  y = dip(60); for (let z = -40; z <= 40; z += 1) y = height(60, z, y); // and a car on it stays on it
  assert.equal(y, dip(60));
  assert.equal(dryDecks([bridge], dip).active, false); // (with nothing under it, a 2 m dip is no second level)
  const joined = { g: [[150, 0], [200, 30]], clear: 5 }; // a street joining at the bridge's end doesn't count
  assert.equal(dryDecks([bridge], dip, new Set(), [joined]).active, false);
});

test('a short span cannot climb past 8% from its ends to clear a street', () => {
  const span = { t: { bridge: 'yes' }, hw: 5, g: [[-20, 0], [20, 0]] }, street = { g: [[0, -30], [0, 30]], clear: 5 };
  assert.equal(dryDecks([span], () => 0, new Set(), [street]).active, false); // 1.6 m up: under the 2 m that makes it a deck
});

test('a sidewalk mapped as its own bridge beside a viaduct is at the viaduct\'s level, not its own', () => {
  const road = { t: { bridge: 'viaduct', highway: 'trunk' }, drive: true, hw: 6, g: [[-160, 0], [160, 0]] };
  const side = { t: { bridge: 'yes', highway: 'footway' }, hw: 1, g: [[-100, 9], [170, 9]] }; // (ends somewhere else, down the slope)
  const alone = dryDecks([side], valley).top(0, 9), d = dryDecks([side, road], valley);
  assert.ok(alone < -3, 'on its own it would sag to ' + alone);
  for (const x of [-60, 0, 90]) assert.ok(Math.abs(d.top(x, 9) - d.top(x, 0)) < 0.01, 'level with the road at x = ' + x);
  const across = { t: { bridge: 'yes', highway: 'footway' }, hw: 1, g: [[0, -100], [0, 100]] }; // a footbridge crossing it isn't its sidewalk
  assert.equal(dryDecks([across, road], valley).top(0, 60), null);
  // the road crosses water too, so it's a water bridge (skipped here, its deck in the ground): the sidewalk is on the ground
  assert.ok(dryDecks([side], valley).top(0, 9) !== null);
  assert.equal(dryDecks([side, road], valley, new Set([road])).top(0, 9), null);
});
