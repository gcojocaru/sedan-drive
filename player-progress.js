// One record and one readwrite transaction per action. IndexedDB serializes transactions on this store across tabs.
import { readGarage, readWallet, earn, buy, price } from './garage.js';
import { readSquares, grant, missing, priceOf, buySquares } from './areas.js';
import { readLog, logDelivery } from './delivery-log.js';
import { readCars, buyCar, carPrice } from './car-catalog.js';
import { stored } from './storage.js';
import { MAX_PAY } from './skill.js';

export const TAXI_RIDES = 5; // the last fares the City panel lists
const LS_CAR = 'sedan-map-car-v1'; // the car selected before cars were sold: kept when the record has no `cars` yet

function legacyProgress(read) {
  return {
    wallet: readWallet(read('sedan-map-wallet-v1'), read('sedan-map-earnings-v1')),
    garage: readGarage(read('sedan-map-garage-v1')),
    squares: readSquares(read('sedan-map-squares-v1')),
    log: readLog(read('sedan-map-deliveries-v1')),
    cars: readCars(undefined, read(LS_CAR))
  };
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('sedan-player-progress', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('progress');
    request.onerror = () => reject(request.error);
    let blocked = false;
    request.onblocked = () => { blocked = true; reject(new Error('Another tab is blocking the progress database')); };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) db.close();
      else { db.onversionchange = () => db.close(); resolve(db); }
    };
  });
}

// Run the operation inside the get callback, while the transaction owns the lock. A successful put can still roll
// back (e.g. quota at commit), so expose only the transaction's completion to the game.
function transact(db, mode, change) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('progress', mode), store = tx.objectStore('progress');
    let result, cause;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(cause ?? tx.error ?? new Error('Progress transaction aborted'));
    const get = store.get('player');
    get.onsuccess = () => {
      try {
        result = change(get.result);
        if (result.state !== get.result) store.put(result.state, 'player');
      } catch (error) { cause = error; tx.abort(); }
    };
  });
}

// Ask the browser to keep the save when the device runs short of space (it may say no). Asked once, after the first saved
// action rather than on opening: Firefox shows the player a prompt, which makes sense once there is something to keep.
const keepSaved = () => navigator.storage?.persist?.();

export async function openProgress(tiles = [], { connect = openDatabase, readLegacy = stored, persist = keepSaved } = {}) {
  let db, initial, session, asked = false;
  const start = current => {
    initial = current ?? legacyProgress(readLegacy);
    if (!Array.isArray(initial.cars)) initial = { ...initial, cars: readCars(undefined, readLegacy(LS_CAR)) }; // (a record from before 0.61.0)
    if (missing(initial.squares, tiles).length) initial = { ...initial, squares: grant(initial.squares, tiles) };
    return { state: initial };
  };
  try {
    db = await connect();
    await transact(db, 'readwrite', start);
  } catch {
    db?.close(); db = null;
    session = initial ?? start().state;
  }
  // Select the backend once. A failed durable action stays failed and can be retried against the same saved record.
  async function run(change, mode = 'readwrite') {
    if (db) {
      const result = await transact(db, mode, current => {
        if (!current) throw new Error('Player progress is missing');
        return change(current);
      });
      if (mode === 'readwrite' && !asked) { asked = true; Promise.resolve().then(persist).catch(() => {}); } // (never waited on, never fails the game)
      return result;
    }
    const result = change(session);
    session = result.state;
    return result;
  }
  return {
    initial, sessionOnly: !db,
    read: () => run(state => ({ state }), 'readonly'),
    deliver: (receipt, stars, time) => run(state => ({
      state: { ...state, wallet: earn(state.wallet, receipt.total), log: logDelivery(state.log, receipt, stars, time) }
    })),
    taxiFare: receipt => run(state => {
      const fares = state.paidTaxiFares ?? [];
      if (fares.includes(receipt.id)) return { state };
      const { wallet } = state;
      const ride = { to: String(receipt.to ?? ''), satisfaction: receipt.satisfaction, base: receipt.base, tip: receipt.tip };
      return { state: { ...state, paidTaxiFares: [...fares, receipt.id], taxiRides: [...(state.taxiRides ?? []), ride].slice(-TAXI_RIDES),
        wallet: { ...wallet, cash: wallet.cash + receipt.total, earned: wallet.earned + receipt.total } } };
    }),
    // a banked skill combo (skill.js): cash and earned, not a delivery
    combo: pay => run(state => {
      const add = Math.max(0, Math.min(MAX_PAY, Math.floor(Number(pay) || 0))), { wallet } = state;
      return { state: { ...state, wallet: { ...wallet, cash: wallet.cash + add, earned: wallet.earned + add } }, pay: add };
    }),
    buyItem: (item, quoted) => run(state => {
      const cost = price(state.garage, item);
      if (cost === null || cost > quoted) return { state, problem: 'The garage price changed. Check the current offer.' };
      const bought = buy(state.garage, state.wallet, item);
      return bought ? { state: { ...state, ...bought }, cost } : { state, problem: 'Not enough cash for this item' };
    }),
    buyCar: (id, quoted) => run(state => {
      const cars = readCars(state.cars);
      if (cars.includes(id)) return { state, cost: 0 };
      if (carPrice(id) > quoted) return { state, problem: 'The car price changed. Check the current offer.' };
      const bought = buyCar(cars, state.wallet, id);
      return bought ? { state: { ...state, cars: bought.cars, wallet: bought.wallet }, cost: bought.cost } : { state, problem: 'Not enough cash for this car' };
    }),
    buyTiles: (tiles, quoted) => run(state => {
      const count = missing(state.squares, tiles).length;
      if (!count) return { state, cost: 0 };
      if (priceOf(state.squares, count) > quoted) return { state, problem: 'The square price changed. Check the current offer.' };
      const bought = buySquares(state.squares, state.wallet, tiles);
      return bought ? { state: { ...state, squares: bought.state, wallet: bought.wallet }, cost: bought.cost }
        : { state, problem: 'Not enough cash for these squares' };
    })
  };
}
