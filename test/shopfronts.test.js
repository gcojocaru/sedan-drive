import test from 'node:test';
import assert from 'node:assert/strict';
import { isGroundBusiness, matchShopfronts, shopDoor, shopKind } from '../shopfronts.js';

const square = (x, z, size) => [[x,z], [x+size,z], [x+size,z+size], [x,z+size]];
const building = (x = 0, t = {}) => ({ t, outer: square(x,0,10), holes: [] });
const bakery = { shop: 'bakery', name: 'Brutăria Ana' };
const cafe = { amenity: 'cafe' };

test('shop signs use the ground-floor category and recorded name', () => {
  const owner = building(0, bakery);
  assert.deepEqual(matchShopfronts([owner], []).get(owner), { kind: 'bakery', name: 'Brutăria Ana' });
  for (const t of [{ shop: 'pharmacy' }, { amenity: 'pharmacy', level: '0;1' }]) assert.equal(shopKind(t), 'pharmacy');
  assert.equal(shopKind({ ...cafe, level: 1 }), null);
  assert.equal(isGroundBusiness({ shop: 'florist', level: '0' }), true);
  assert.equal(isGroundBusiness({ shop: 'closed' }), false);
  assert.equal(isGroundBusiness({ ...cafe, level: '-1' }), false);
});

test('a mapped point can sit inside a building or on its exterior wall', () => {
  const owner = building();
  owner.holes.push(square(3,3,3));
  for (const p of [[1,1], [1,0]]) {
    assert.deepEqual(matchShopfronts([owner], [{ p, t: cafe }]).get(owner), { kind: 'cafe', name: '', point: p });
  }
  for (const p of [[4,4], [3,4], [-2,5]]) assert.equal(matchShopfronts([owner], [{ p, t: cafe }]).size, 0);
});

test('shared walls, overlapping footprints and competing tenants keep generic fronts', () => {
  const owner = building();
  for (const other of [building(10), building(5)]) {
    assert.equal(matchShopfronts([owner,other], [{ p: [10,5], t: bakery }]).size, 0);
  }
  const shop = { p: [1,1], t: bakery };
  for (const t of [cafe, { shop: 'florist', level: '0' }]) {
    assert.equal(matchShopfronts([owner], [shop, { p: [2,2], t }]).size, 0);
    assert.equal(matchShopfronts([building(0,t)], [shop]).size, 0);
  }
  const same = building(0, bakery);
  assert.equal(matchShopfronts([same], [shop]).get(same).point, shop.p);
});

test('use one identifiable street entrance with enough space above it', () => {
  const face = { wall: { a: [0,0], dx: 1, dz: 0, exterior: true, length: 10, height: 3 }, score: 1, doors: [2,8] };
  const shop = { point: [7,1] };
  assert.equal(shopDoor([face], shop).u, 8);
  assert.equal(shopDoor([face], { point: [5,0] }), null);
  assert.equal(shopDoor([face], {}), null);
  assert.equal(shopDoor([{ ...face, doors: [4] }], {}).u, 4);
  for (const change of [{ exterior: false }, { courtyard: true }, { height: 2 }, { length: 2 }]) {
    assert.equal(shopDoor([{ ...face, wall: { ...face.wall, ...change } }], shop), null);
  }
  assert.equal(shopDoor([{ ...face, score: Infinity }], shop), null);
});
