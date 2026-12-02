import test from 'node:test';
import assert from 'node:assert/strict';
import { openProgress } from '../player-progress.js';

const first = { x: 1, y: 2 }, next = { x: 2, y: 2 };
const receipt = { total: 50, taken: 42, allowed: 60, drops: 1 };
const legacyLog = { t: 450, pay: 30, stars: 3, taken: 40, allowed: 60 };
const legacy = {
  'sedan-map-wallet-v1': { cash: 100, earned: 200, jobs: 4 },
  'sedan-map-earnings-v1': { total: 50, jobs: 1 },
  'sedan-map-garage-v1': { levels: { brakes: 1 }, paint: 'navy', paints: ['navy'] },
  'sedan-map-squares-v1': { squares: ['0/2'], bought: 1 },
  'sedan-map-deliveries-v1': [legacyLog]
};

// Schedule one transaction at a time, as IndexedDB does for writers on the same store.
// A put stages a new value, and aborting the commit discards it.
function databaseFixture() {
  let record, queue = Promise.resolve(), failCommit = false;
  return {
    failNextCommit() { failCommit = true; },
    transaction() {
      const request = {};
      let staged;
      const store = { get: () => request, put(value) { staged = structuredClone(value); } };
      const tx = { objectStore: () => store };
      queue = queue.then(() => {
        request.result = structuredClone(record);
        request.onsuccess();
        if (failCommit) {
          failCommit = false;
          tx.error = new Error('Commit failed');
          tx.onabort();
        } else {
          if (staged) record = staged;
          tx.oncomplete();
        }
      });
      return tx;
    }
  };
}

test('migration preserves garage, wallet, history and purchased land, and runs once across tabs', async () => {
  const db = databaseFixture(), connect = () => db;
  const a = await openProgress([first], { connect, readLegacy: key => legacy[key] });
  assert.deepEqual(a.initial.wallet, legacy['sedan-map-wallet-v1']);
  assert.equal(a.initial.garage.paint, 'navy');
  assert.equal(a.initial.garage.levels.brakes, 1);
  assert.deepEqual(a.initial.squares, { squares: ['0/2','1/2'], bought: 1 });
  assert.deepEqual(a.initial.log, [legacyLog]);

  const b = await openProgress([first], { connect, readLegacy: () => assert.fail('unexpected second migration') });
  const [purchase, other] = await Promise.all([a.buyItem('engine', 60), b.buyTiles([next], 69)]);
  assert.equal(purchase.cost, 60);
  assert.match(other.problem, /cash/);
  const { state } = await b.read();
  assert.equal(state.wallet.cash, 40);
  assert.equal(state.garage.levels.engine, 1);
  assert.deepEqual(state.squares, a.initial.squares);
});

test('an aborted delivery changes neither the wallet nor the log, and a retry credits both', async () => {
  const db = databaseFixture();
  const progress = await openProgress([], { connect: () => db, readLegacy: key => legacy[key] });
  db.failNextCommit();
  await assert.rejects(progress.deliver(receipt, 2, 500), /Commit failed/);
  assert.deepEqual((await progress.read()).state, progress.initial);
  const { state } = await progress.deliver(receipt, 2, 500);
  assert.deepEqual(state.wallet, { cash: 150, earned: 250, jobs: 5 });
  assert.equal(state.log.length, 2);
  assert.equal(state.log.at(-1).pay, receipt.total);
});

test('session play starts from older delivery earnings when IndexedDB is unavailable', async () => {
  const progress = await openProgress([first], {
    connect() { throw new Error('Storage unavailable'); },
    readLegacy: key => key === 'sedan-map-earnings-v1' ? { total: 100, jobs: 2 } : null
  });
  assert.equal(progress.sessionOnly, true);
  assert.deepEqual(progress.initial.wallet, { cash: 100, earned: 100, jobs: 2 });
  const { state } = await progress.buyTiles([next], 60);
  assert.deepEqual(state.wallet, { cash: 40, earned: 100, jobs: 2 });
  assert.deepEqual(state.squares, { squares: ['1/2','2/2'], bought: 1 });
  assert.deepEqual((await progress.read()).state, state);
});
