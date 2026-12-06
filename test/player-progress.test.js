import test from 'node:test';
import assert from 'node:assert/strict';
import { openProgress, PAID_IDS } from '../player-progress.js';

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
function databaseFixture(saved) {
  let record = saved, queue = Promise.resolve(), failCommit = false;
  return {
    close() {},
    read: () => record,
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

test('cars: an older save keeps the selected car, buying one is saved with the cash and checked against the price', async () => {
  const db = databaseFixture(), connect = () => db;
  const old = { ...legacy, 'sedan-map-car-v1': 'mazda', 'sedan-map-wallet-v1': { cash: 1600, earned: 1600, jobs: 30 } };
  const a = await openProgress([], { connect, readLegacy: key => old[key] });
  assert.deepEqual(a.initial.cars, ['sedan', 'vaz', 'mazda']);
  assert.match((await a.buyCar('skoda', 1000)).problem, /price changed/);
  const bought = await a.buyCar('skoda', 1500);
  assert.equal(bought.cost, 1500);
  assert.deepEqual(bought.state.cars, ['sedan', 'vaz', 'mazda', 'skoda']);
  assert.equal(bought.state.wallet.cash, 100);
  assert.match((await a.buyCar('volvo', 10000)).problem, /cash/);
  assert.equal((await a.buyCar('skoda', 1500)).cost, 0, 'owned already: nothing taken');
  assert.equal((await a.read()).state.wallet.cash, 100);
});

test('cars: a record saved before cars were sold gains the list once, keeping the selected car', async () => {
  const before = { wallet: { cash: 70, earned: 70, jobs: 3 }, garage: { levels: { engine: 1, brakes: 0, tyres: 0, padding: 0 }, paints: ['factory'], paint: 'factory' },
    squares: { squares: ['1/2'], bought: 0 }, log: [] }; // (as 0.60 saved it)
  const db = databaseFixture(before), connect = () => db;
  const old = { 'sedan-map-car-v1': 'volvo', 'sedan-map-username-v1': 'Ana' };
  const a = await openProgress([], { connect, readLegacy: key => key in old ? old[key] : assert.fail('only the car and the name are read') });
  assert.deepEqual(a.initial, { ...before, cars: ['sedan', 'vaz', 'volvo'], paidTaxiFares: [], paidDeliveries: [], taxiRides: [], name: 'Ana', since: a.initial.since });
  const b = await openProgress([], { connect, readLegacy: () => assert.fail('migrated once') });
  assert.deepEqual(b.initial.cars, ['sedan', 'vaz', 'volvo']);
});

test('a failed or concurrent taxi payout can be retried once without adding a delivery', async () => {
  const db = databaseFixture(), options = { connect: () => db, readLegacy: k => legacy[k] };
  const a = await openProgress([first], options), b = await openProgress([first], options);
  const fare = { id: 'one-fare', to: 'Rue Lepic', satisfaction: 90, base: 15, tip: 6, total: 21 };
  db.failNextCommit();
  await assert.rejects(a.taxiFare(fare));
  await Promise.all([a.taxiFare(fare), b.taxiFare(fare)]);
  const saved = (await openProgress([first], options)).initial;
  assert.deepEqual(saved.wallet, { cash: 121, earned: 221, jobs: 4 });
  assert.deepEqual(saved.paidTaxiFares, [fare.id]);
  assert.deepEqual(saved.taxiRides, [{ to: 'Rue Lepic', satisfaction: 90, base: 15, tip: 6 }], 'one ride per fare');
  for (let i = 0; i < 7; i++) await a.taxiFare({ ...fare, id: 'fare-' + i, to: 'Street ' + i });
  assert.deepEqual((await a.read()).state.taxiRides.map(r => r.to), ['Street 2', 'Street 3', 'Street 4', 'Street 5', 'Street 6'], 'the last five');
  assert.deepEqual(saved.log, a.initial.log);
  for (let i = 0; i < PAID_IDS + 10; i++) await a.taxiFare({ ...fare, id: 'many-' + i });
  const ids = (await a.read()).state.paidTaxiFares;
  assert.equal(ids.length, PAID_IDS); assert.equal(ids.at(-1), 'many-' + (PAID_IDS + 9), 'only the last ids: the save never outgrows its row');
});

test('a delivery retried after a save whose reply was lost is paid once', async () => {
  const db = databaseFixture(), options = { connect: () => db, readLegacy: k => legacy[k] };
  const a = await openProgress([first], options), w = a.initial.wallet;
  const paid = { ...receipt, id: 'job-1' };
  await a.deliver(paid, 2, 500); await a.deliver(paid, 2, 500); // (the second: the retry)
  const { state } = await a.read();
  assert.deepEqual(state.wallet, { cash: w.cash + paid.total, earned: w.earned + paid.total, jobs: w.jobs + 1 });
  assert.equal(state.log.length, a.initial.log.length + 1);
  await a.deliver({ ...receipt, id: 'job-2' }, 2, 500);
  assert.equal((await a.read()).state.wallet.jobs, w.jobs + 2);
});

test('a banked combo adds a capped whole sum to cash and earned, not a delivery', async () => {
  const db = databaseFixture(), options = { connect: () => db, readLegacy: k => legacy[k] };
  const a = await openProgress([first], options), w = a.initial.wallet;
  assert.equal((await a.combo(9)).pay, 9);
  assert.equal((await a.combo(400)).pay, 15, 'capped at a combo\'s most');
  assert.equal((await a.combo(-3)).pay, 0); assert.equal((await a.combo('x')).pay, 0);
  assert.deepEqual((await a.read()).state.wallet, { cash: w.cash + 24, earned: w.earned + 24, jobs: w.jobs });
});

test('the browser is asked to keep the save once, after the first saved action: not on opening, not without IndexedDB, and a refusal changes nothing', async () => {
  let asks = 0; const persist = () => { asks++; return Promise.reject(new Error('Not allowed')); };
  const progress = await openProgress([], { connect: () => databaseFixture(), readLegacy: key => legacy[key], persist });
  await progress.read(); await null;
  assert.equal(asks, 0, 'not on opening or reading');
  await progress.deliver(receipt, 2, 500); await progress.buyItem('engine', 60); await null;
  assert.equal(asks, 1, 'once');
  const { state } = await progress.read();
  assert.deepEqual(state.wallet, { cash: 90, earned: 250, jobs: 5 }, 'the refused ask left the save as it was');
  const session = await openProgress([], { connect() { throw new Error('Storage unavailable'); }, readLegacy: () => null, persist });
  await session.deliver(receipt, 2, 500); await null;
  assert.equal(asks, 1, 'nothing to keep without IndexedDB');
  const throwing = await openProgress([], { connect: () => databaseFixture(), readLegacy: () => null, persist() { throw new Error('No storage API'); } });
  await throwing.deliver(receipt, 2, 500); // (doesn't reject)
});

// The online store as player-progress.js sees it (online-store.js has its own tests): one record, or unreachable.
function cloudFixture(record = null, { down = false, signedIn = true } = {}) {
  return {
    record: () => record, signedIn: () => signedIn,
    async transact(change) {
      if (down) throw new Error('No connection');
      const result = change(structuredClone(record));
      record = structuredClone(result.state);
      return result;
    }
  };
}
const settle = () => new Promise(r => setTimeout(r));

test('online: the first time, this browser\'s progress is uploaded; purchases are saved online and copied here', async () => {
  const db = databaseFixture(), cloud = cloudFixture();
  const p = await openProgress([first], { connect: () => db, readLegacy: key => legacy[key], online: cloud, persist() {} });
  assert.equal(p.online, true);
  assert.equal(p.sessionOnly, false);
  assert.equal(cloud.record().wallet.cash, 100);
  assert.deepEqual(cloud.record().squares, p.initial.squares);
  assert.equal((await p.buyItem('engine', 60)).cost, 60);
  assert.equal(cloud.record().wallet.cash, 40);
  await settle();
  assert.equal(db.read().wallet.cash, 40);
});

test('online: the save online wins over this browser\'s, which becomes its copy', async () => {
  const db = databaseFixture(), mine = { ...legacy['sedan-map-wallet-v1'], cash: 500 };
  const p = await openProgress([], { connect: () => db, readLegacy: key => legacy[key], online: cloudFixture({ wallet: mine }), persist() {} });
  assert.equal(p.initial.wallet.cash, 500);
  assert.equal(db.read().wallet.cash, 500);
});

test('online: with the profile unreachable the drive starts from the copy and keeps nothing; never online stays local', async () => {
  const copy = { wallet: { cash: 70, earned: 70, jobs: 1 } }, db = databaseFixture(copy);
  const away = await openProgress([], { connect: () => db, readLegacy: () => null, online: cloudFixture(null, { down: true }), persist() {} });
  assert.equal(away.offline, true);
  assert.equal(away.sessionOnly, true);
  assert.equal(away.initial.wallet.cash, 70);
  await away.combo(10);
  assert.equal(db.read().wallet.cash, 70);

  const fresh = await openProgress([], { connect: () => databaseFixture(), readLegacy: () => null,
    online: cloudFixture(null, { down: true, signedIn: false }), persist() {} });
  assert.equal(fresh.offline, false);
  assert.equal(fresh.sessionOnly, false);
});

test('a partial or damaged record opens with its valid parts and defaults for the rest', async () => {
  const db = databaseFixture({ wallet: { cash: 10, earned: 10, jobs: 1 }, garage: 'junk', taxiRides: 3 });
  const p = await openProgress([first], { connect: () => db, readLegacy: () => null, online: null, persist() {} });
  assert.equal(p.sessionOnly, false);
  assert.equal(p.initial.wallet.cash, 10);
  assert.equal(p.initial.garage.levels.engine, 0);
  assert.deepEqual(p.initial.log, []);
  assert.deepEqual(p.initial.taxiRides, []);
  assert.deepEqual(p.initial.squares.squares, ['1/2']);
});

test('the driver name moves into the save, a rename is saved, and a bad one is refused', async () => {
  const db = databaseFixture();
  const p = await openProgress([], { connect: () => db, readLegacy: key => key === 'sedan-map-username-v1' ? 'Ana' : null, online: null, persist() {} });
  assert.equal(p.initial.name, 'Ana');
  assert.equal((await p.rename('Ana B')).state.name, 'Ana B');
  assert.equal(db.read().name, 'Ana B');
  assert.match((await p.rename(' padded ')).problem, /1–24/);
  assert.equal(db.read().name, 'Ana B');
  const none = await openProgress([], { connect: () => databaseFixture(), readLegacy: () => null, online: null, persist() {} });
  assert.match(none.initial.name, /^Driver \d{4}$/);
});

test('`since` is the first delivery for an older save, and stays once set', async () => {
  const db = databaseFixture({ wallet: { cash: 30, earned: 30, jobs: 1 }, log: [legacyLog] });
  const p = await openProgress([], { connect: () => db, readLegacy: () => null, online: null, persist() {} });
  assert.equal(p.initial.since, legacyLog.t);
  const again = await openProgress([], { connect: () => db, readLegacy: () => null, online: null, persist() {} });
  assert.equal(again.initial.since, legacyLog.t);
});
