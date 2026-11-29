import test from 'node:test';
import assert from 'node:assert/strict';
import { readSquares, missing, priceOf, grant, buySquares, PRICE0 } from '../areas.js';

const sq = (x, y) => ({ x, y });

test('stored squares are read safely: well-formed, each once', () => {
  assert.deepEqual(readSquares(null), { squares: [], bought: 0 });
  assert.deepEqual(readSquares({ squares: ['1/2', '1/2', 'x/3', 4, '12345/67890', '123456/1'], bought: 9 }), { squares: ['1/2', '12345/67890'], bought: 2 });
  assert.deepEqual(readSquares({ squares: 'nope', bought: -3 }), { squares: [], bought: 0 });
});

test('the first square costs 60, each owned makes the next 15% dearer; a first crossing is about 130', () => {
  const none = readSquares(null);
  assert.equal(priceOf(none, 1), PRICE0);
  assert.equal(priceOf(none, 2), 60 + 69);
  const ten = { squares: Array.from({ length: 13 }, (_, i) => i + '/0'), bought: 9 };
  assert.equal(priceOf(ten, 1), Math.round(60 * 1.15 ** 9)); // the 10th square bought, about 211
  assert.equal(priceOf(none, 0), 0);
});

test('free squares and bought ones: only what is missing is paid for, never more than the cash', () => {
  const start = grant(readSquares(null), [sq(1, 1), sq(2, 1), sq(1, 2), sq(2, 2)]);
  assert.equal(start.squares.length, 4); assert.equal(priceOf(start, 2), 129, 'free squares don\'t raise prices: a first crossing is 60 + 69');
  assert.deepEqual(grant(start, [sq(1, 1)]), start, 'granting again changes nothing');
  const next = [sq(2, 1), sq(3, 1), sq(2, 2), sq(3, 2)];
  assert.deepEqual(missing(start, next), [sq(3, 1), sq(3, 2)]);
  const cost = priceOf(start, 2);
  assert.equal(buySquares(start, { cash: cost - 1, earned: 500, jobs: 9 }, next), null, 'one short');
  const bought = buySquares(start, { cash: cost + 5, earned: 500, jobs: 9 }, next);
  assert.equal(bought.cost, cost); assert.deepEqual(bought.wallet, { cash: 5, earned: 500, jobs: 9 });
  assert.equal(bought.state.squares.length, 6); assert.equal(bought.state.bought, 2); assert.deepEqual(missing(bought.state, next), []);
  assert.deepEqual(buySquares(bought.state, bought.wallet, next), { state: bought.state, wallet: bought.wallet, cost: 0 }, 'owned already: free');
});

test('for sale: the squares along the sides of yours; fast travel needs a 2×2 block you own whole', async () => {
  const { forSale, ownedBlock } = await import('../areas.js');
  const start = grant(readSquares(null), [sq(1, 1), sq(2, 1), sq(1, 2), sq(2, 2)]), name = t => t.x + '/' + t.y;
  assert.deepEqual(forSale(start).map(name).sort(), ['0/1', '0/2', '1/0', '1/3', '2/0', '2/3', '3/1', '3/2']);
  assert.deepEqual(ownedBlock(start, sq(1, 1)), { X: 2, Y: 2 }, 'its corner is the block\'s middle');
  const plus = grant(start, [sq(3, 1)]);
  assert.equal(ownedBlock(plus, sq(3, 1)), null, 'a lone square bought: not a whole block yet');
  assert.deepEqual(ownedBlock(grant(plus, [sq(3, 2)]), sq(3, 1)), { X: 3, Y: 2 });
});

test('each square\'s price in turn adds up to what a crossing costs', async () => {
  const { pricesOf } = await import('../areas.js');
  const three = { squares: ['1/1', '2/1', '1/2', '2/2', '3/1', '3/2', '1/0'], bought: 3 };
  assert.deepEqual(pricesOf(three, 2), [91, 105]); assert.equal(priceOf(three, 2), 196);
});
