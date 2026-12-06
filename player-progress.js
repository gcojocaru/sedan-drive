// One record and one readwrite transaction per action. IndexedDB serializes transactions on this store across tabs.
import { readGarage, readWallet, earn, buy, price } from './garage.js';
import { readSquares, grant, missing, priceOf, buySquares } from './areas.js';
import { readLog, logDelivery } from './delivery-log.js';
import { readCars, buyCar, carPrice } from './car-catalog.js';
import { stored, keep } from './storage.js';
import { MAX_PAY } from './skill.js';
import { SUPABASE, onlineStore } from './online-store.js';
import { validUsername } from './multiplayer.js';

export const TAXI_RIDES = 5; // the last fares the City panel lists
// The ids of the last payments: a retry after a save whose reply was lost (the online row already has it) pays nothing
// more. Only the last few are kept, as a retry comes right after; the online row has a 256 KB limit.
export const PAID_IDS = 50;
const paidOnce = (ids, id) => [...ids, id].slice(-PAID_IDS);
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

// Every record opened, from this browser or online, goes through the same checks as the old stored keys: one saved by an
// older or newer version, or edited by hand, opens with what's valid in it instead of failing the drive.
const list = a => Array.isArray(a) ? a : [];
// The driver name comes with the save (before 0.82.0 it was only in this browser: LS_NAME), and `since` is when the
// player started, from their first delivery when the save is older than the field.
const LS_NAME = 'sedan-map-username-v1';
const clean = (s, read) => {
  const log = readLog(s?.log), name = validUsername(s?.name) ? s.name : read(LS_NAME);
  return { ...s, wallet: readWallet(s?.wallet), garage: readGarage(s?.garage), squares: readSquares(s?.squares), log,
    cars: Array.isArray(s?.cars) ? readCars(s.cars) : readCars(undefined, read(LS_CAR)), paidTaxiFares: list(s?.paidTaxiFares).slice(-PAID_IDS), paidDeliveries: list(s?.paidDeliveries).slice(-PAID_IDS), taxiRides: list(s?.taxiRides),
    name: validUsername(name) ? name : 'Driver ' + Math.floor(1000 + Math.random() * 9000),
    since: Number.isFinite(s?.since) ? s.since : Math.min(Date.now(), ...log.map(e => e.t)) };
};

const SESSION = 'sedan-profile-session-v1';
const TRIP = 'sedan-profile-signin-v1'; // a GitHub sign-in in flight: { verifier, provider, back, link }, cleared on return
// Only where the session can be kept: otherwise every page load would sign up a new player (and Node, the tests, stays offline).
const canKeep = () => { try { localStorage.setItem(SESSION + '-probe', '1'); localStorage.removeItem(SESSION + '-probe'); return true; } catch { return false; } };
const cloud = SUPABASE && canKeep() && onlineStore(SUPABASE, { load: () => stored(SESSION), save: s => keep(SESSION, s),
  captcha: SUPABASE.turnstile && (() => turnstileToken(SUPABASE.turnstile)), trip: { load: () => stored(TRIP), save: t => keep(TRIP, t) } });

// Back from GitHub: finish the sign-in before the page reads its address, and put the address back as it was. → null
// (not a return), or the words to show. When that GitHub account already has a profile it goes round again to sign in
// to it, and never resolves, as the page is leaving.
export async function finishSignIn() {
  const query = new URLSearchParams(location.search);
  if (!query.has('error')) new URLSearchParams(location.hash.slice(1)).forEach((v, k) => k.startsWith('error') && query.set(k, v));
  const r = cloud && await cloud.finish(query);
  if (!r) return null;
  if (r.go) { location.assign(r.go); return new Promise(() => {}); }
  history.replaceState(null, '', r.back);
  return r.problem ? 'Not signed in: ' + r.problem : 'Signed in: this profile now opens on every device you sign in on with GitHub.';
}

// Cloudflare Turnstile (non-interactive: a small spinner in a corner, nothing to click), run once when a browser signs up,
// not on later starts. If it fails, so does the sign-up, and the drive saves in this browser as before. shortcut: Turnstile's script must load from Cloudflare (it can't be
// vendored), the one script from another site; it's fetched only for that first sign-up.
function turnstileToken(sitekey) {
  return new Promise((resolve, reject) => {
    const run = () => {
      const box = document.body.appendChild(Object.assign(document.createElement('div'), { style: 'position:fixed;right:12px;bottom:12px;z-index:99' })), end = f => v => { box.remove(); f(v); };
      const fail = end(() => reject(new Error('CAPTCHA failed')));
      window.turnstile.render(box, { sitekey, callback: end(resolve), 'error-callback': fail, 'timeout-callback': fail });
    };
    if (window.turnstile) return run();
    const script = document.head.appendChild(document.createElement('script'));
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onload = run; script.onerror = () => reject(new Error('CAPTCHA did not load'));
  });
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

// Online (when SUPABASE is set and reachable) the row there is the save, and this browser's record follows it as a copy.
// The first time online, this browser's progress is uploaded. With a profile online but no connection, the drive starts
// from the copy and what's earned is kept only for this drive, so the two saves never part ways.
export async function openProgress(tiles = [], { connect = openDatabase, readLegacy = stored, persist = keepSaved, online = cloud } = {}) {
  let db, initial, session, asked = false, remote = null, offline = false;
  const start = current => {
    initial = clean(current ?? legacyProgress(readLegacy), readLegacy);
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
  if (online) {
    const local = initial;
    try {
      await online.transact(current => start(current ?? local)); remote = online;
      if (db) await transact(db, 'readwrite', () => ({ state: initial })).catch(() => {}); // (the copy, for a start without a connection)
    }
    catch {
      initial = local;
      if (online.signedIn()) { offline = true; db?.close(); db = null; session = local; }
    }
  }
  // Select the backend once. A failed durable action stays failed and can be retried against the same saved record.
  async function run(change, mode = 'readwrite') {
    if (remote) {
      const result = await remote.transact(current => {
        if (!current) throw new Error('Player progress is missing');
        return change(current);
      });
      if (db && mode === 'readwrite') transact(db, 'readwrite', () => ({ state: result.state })).catch(() => {}); // (the copy)
      return result;
    }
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
    initial, sessionOnly: !db && !remote, online: !!remote, offline,
    account: () => remote?.account?.() ?? null, // (null offline: nothing to sign in to)
    signIn: async () => location.assign(await remote.signIn('github', location.href)),
    read: () => run(state => ({ state }), 'readonly'),
    rename: name => run(state => !validUsername(name) ? { state, problem: 'Driver names are 1–24 characters, with no spaces at either end.' }
      : { state: name === state.name ? state : { ...state, name } }),
    // receipt.id: the payment's own (drive-map.js), the same on a retry
    deliver: (receipt, stars, time) => run(state => {
      const ids = list(state.paidDeliveries);
      if (receipt.id && ids.includes(receipt.id)) return { state };
      return { state: { ...state, wallet: earn(state.wallet, receipt.total), log: logDelivery(state.log, receipt, stars, time), ...(receipt.id && { paidDeliveries: paidOnce(ids, receipt.id) }) } };
    }),
    taxiFare: receipt => run(state => {
      const fares = state.paidTaxiFares ?? [];
      if (fares.includes(receipt.id)) return { state };
      const { wallet } = state;
      const ride = { to: String(receipt.to ?? ''), satisfaction: receipt.satisfaction, base: receipt.base, tip: receipt.tip };
      return { state: { ...state, paidTaxiFares: paidOnce(fares, receipt.id), taxiRides: [...(state.taxiRides ?? []), ride].slice(-TAXI_RIDES),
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
