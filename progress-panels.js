// The player's progress on the real-map page (drive-map.js): the save as last read (wallet, garage, squares, delivery
// log, cars, taxi rides), what the garage makes of the car (tuning), every save through player-progress.js, the wallet
// line under the status box, and the three panels it feeds: Garage (G), City (L) and Profile (Y). Other tabs' saves
// arrive on a BroadcastChannel and only make it read the save again: prices and balances come from the transaction.
// c: what it needs from the game, read when used (getters for what changes: the region, the jobs under way…).
// → pp: { wallet, garage, squares, log, cars, taxiRides, tuning, save(action, label), refresh(), status(message),
// showWallet(), cheapest(), openGarage(), openCity(), openProfile(), listen() }
import { JOB_LEVELS, levelOf } from './delivery.js';
import { logStats } from './delivery-log.js';
import { cityPanel } from './city-panel.js';
import { regionAround, toLatLon, tileBounds } from './area-tiles.js';
import { CARS, carOf, carPrice } from './car-catalog.js';
import { carTuning, price, UPGRADES, PAINTS } from './garage.js';
import { garageStudio } from './garage-studio.js';
import { garagePanel } from './garage-panel.js';
import { profilePanel, profileView } from './profile-panel.js';
import { LS_CAR } from './map-picker.js';
import { keep } from './storage.js';

const $ = id => document.getElementById(id);

export function progressPanels(c) {
  const { progress, flash } = c;
  const { wallet, garage, squares, log, cars, taxiRides = [] } = progress.initial;
  const pp = { wallet, garage, squares, log, cars, taxiRides, tuning: carTuning(garage) };
  let lastSave = progress.initial, changes = null; // (the whole save as last read, for the Profile panel)
  const garageEl = $('garage'), cityEl = $('city'), profileEl = $('profile');

  pp.showWallet = () => { // cash, deliveries and the level they reached (and how many more to the next)
    const { wallet, squares } = pp, i = levelOf(wallet.jobs), up = JOB_LEVELS[i + 1], from = JOB_LEVELS[i].from;
    c.taxi.unlock(wallet.jobs);
    $('wallet').hidden = !wallet.jobs && !wallet.cash;
    $('walletCash').textContent = '$' + wallet.cash;
    $('walletLevel').textContent = JOB_LEVELS[i].name + ' · ' + wallet.jobs + (wallet.jobs === 1 ? ' delivery' : ' deliveries') + ' · ' + squares.squares.length + ' squares' + (up ? ' · ' + (up.from - wallet.jobs) + ' to go' : ' · top level');
    $('walletBar').style.width = (up ? 100 * (wallet.jobs - from) / (up.from - from) : 100) + '%';
  };
  pp.cheapest = () => Math.min(...[...Object.keys(UPGRADES), ...PAINTS.map(p => p[0])].map(i => price(pp.garage, i)).filter(p => p > 0));

  // ---- garage: delivery money buys upgrades and paint (G) ----
  const shop = garagePanel($('garageItems'), async item => {
    if (item.startsWith('car:')) { switchCar(item.slice(4)); return; }
    const bought = await pp.save(progress.buyItem(item, price(pp.garage, item)), 'Garage purchase');
    if (!bought) return;
    const fit = UPGRADES[item], paint = PAINTS.find(p => p[0] === item); // say what the money did (the bars move too)
    $('garageReceipt').textContent = fit ? fit.label + ' fitted — ' + fit.levels[pp.garage.levels[item] - 1][1] : 'Painted in ' + paint[1];
  }, c.carId);
  const studio = garageStudio($('garageFloor'), $('garageStatus'));
  const garageCar = $('garageCar');
  garageCar.replaceChildren(...CARS.map(car => new Option(car.name, car.id)));
  function previewCar() {
    const { engine, hp } = carOf(garageCar.value).stats;
    $('garageEngine').textContent = engine + ' · ' + hp + ' hp';
    $('garageBalance').textContent = '$' + pp.wallet.cash.toLocaleString();
    $('garageReceipt').textContent = '';
    shop.draw(pp.garage, pp.wallet, pp.cars, garageCar.value);
    studio.show(garageCar.value, pp.tuning.paint);
  }
  garageCar.onchange = previewCar;
  async function switchCar(id) { // buy it if need be, then reload here in it (the car is loaded with the world)
    if (!pp.cars.includes(id)) { if (!await pp.save(progress.buyCar(id, carPrice(id)), 'Car purchase')) return; flash(carOf(id).name + ' bought', 'money'); }
    if (c.busy) { $('garageReceipt').textContent = 'Finish or cancel the job before switching cars.'; return; }
    keep(LS_CAR, id); c.reload();
  }
  // ---- the City panel (L, the City button): the delivery dashboard, and the map of the squares you own ----
  const city = cityPanel($('cityBody'), {
    async buy(tile, quoted) {
      const got = await pp.save(progress.buyTiles([tile], quoted), 'Map purchase');
      if (got?.cost) flash('Bought for $' + got.cost + ' · ' + pp.squares.squares.length + ' squares of map', 'money');
    },
    travel(block) { // fast travel: the 2×2 block you own round that corner, built in place as a crossing is
      const b = tileBounds({ x: block.X, y: block.Y }), lat = +b.n.toFixed(4), lon = +b.w.toFixed(4); cityEl.close();
      const region = c.region;
      if (regionAround(lat, lon).lat === region.lat && regionAround(lat, lon).lon === region.lon) { flash('You\'re here already'); return; }
      c.travel({ lat, lon, title: 'Driving to your squares', entry: { x: 0, z: 0, h: c.st.h }, need: 0, anywhere: true });
    }
  });
  function drawCity() {
    const { wallet, log, taxiRides, squares } = pp, i = levelOf(wallet.jobs), up = JOB_LEVELS[i + 1], region = c.region;
    city.draw({ wallet, level: 'Level ' + (i + 1) + ' · ' + JOB_LEVELS[i].name, toNext: up ? up.from - wallet.jobs : 0, stats: logStats(log, Date.now()), log, taxiRides, bestCombo: c.bestCombo,
      owned: squares, region, car: c.corner ? null : toLatLon(region, c.st.pos.x, c.st.pos.z), busy: c.busy });
  }
  // ---- the Profile panel (Y, Menu → Profile): name, level, where the save is kept, the record (profile-panel.js) ----
  const profileUi = profilePanel($('profileBody'), { rename: value => { if (value !== c.username) pp.save(progress.rename(value), 'Driver name'); }, signIn: progress.signIn });
  const drawProfile = () => profileUi.draw(profileView(lastSave, { saved: progress.online ? 'online' : progress.sessionOnly ? 'drive' : 'browser', bests: c.bests, account: progress.account() }));

  // ---- saves ----
  function apply(state) {
    const paintChanged = state.garage.paint !== pp.garage.paint, tyresChanged = state.garage.levels.tyres !== pp.garage.levels.tyres;
    const mapChanged = state.wallet.cash !== pp.wallet.cash || state.squares.squares.length !== pp.squares.squares.length;
    lastSave = state;
    ({ wallet: pp.wallet, garage: pp.garage, squares: pp.squares, log: pp.log, cars: pp.cars, taxiRides: pp.taxiRides = [] } = state);
    pp.tuning = carTuning(pp.garage);
    c.applied({ state, paintChanged, tyresChanged, mapChanged }); // (the car's grip and paint, the driver's name online, the edge's offer)
    pp.showWallet();
    if (garageEl.open) {
      shop.draw(pp.garage, pp.wallet, pp.cars, garageCar.value);
      $('garageBalance').textContent = '$' + pp.wallet.cash.toLocaleString();
      studio.repaint(pp.tuning.paint);
    }
    if (cityEl.open) drawCity();
    if (profileEl.open) drawProfile();
  }
  pp.status = (message = '') => {
    const note = [message, c.paymentWaiting ? 'Use Start delivery (J) to retry your payment.' : '',
      progress.offline ? 'Your online save can\'t be reached. Progress made now lasts for this drive.'
        : progress.sessionOnly ? 'Browser storage is unavailable. Progress lasts for this drive.' : ''].filter(Boolean).join(' ');
    for (const el of document.querySelectorAll('[data-progress-status]')) {
      el.textContent = note; el.hidden = !note;
    }
  };
  pp.refresh = async () => {
    let state;
    try { ({ state } = await progress.read()); }
    catch { pp.status('Saved progress could not be read.'); return; }
    apply(state);
  };
  pp.save = async (action, label) => {
    let result;
    try { result = await action; }
    catch { pp.status(label + ' could not be saved.'); return null; }
    apply(result.state);
    pp.status(result.problem);
    if (result.problem) return null;
    changes?.postMessage('changed');
    return result;
  };
  pp.listen = () => { // other tabs' saves (and coming back to this one) read the save again
    if (!progress.sessionOnly) {
      // Notifications only invalidate the view. Prices and balances always come from the transaction.
      try { changes = new BroadcastChannel('sedan-player-progress'); } catch {}
      if (changes) { changes.onmessage = pp.refresh; changes.postMessage('changed'); }
      window.addEventListener('focus', pp.refresh);
      pp.refresh();
    }
    pp.status();
  };

  // ---- opening the panels (driving pauses while one is open) ----
  pp.openCity = () => {
    if (c.paused()) return; c.clearKeys();
    cityEl.showModal(); drawCity(); cityEl.scrollTop = 0; pp.refresh(); // (drawn open: the map needs its size to place the squares) (focusing Back to driving scrolls to the bottom)
  };
  $('cityButton').onclick = () => { pp.openCity(); $('cityButton').blur(); };
  pp.openGarage = () => {
    if (c.paused()) return;
    c.onGarage(); c.clearKeys();
    garageCar.value = c.carId;
    garageEl.showModal();
    garageEl.querySelector('.garage-shop').scrollTop = 0;
    previewCar();
    pp.refresh();
  };
  garageEl.addEventListener('close', () => { if (!garageEl.open) studio.close(); });
  $('garageButton').onclick = () => { pp.openGarage(); $('garageButton').blur(); };
  pp.openProfile = () => { if (c.paused()) return; c.clearKeys(); profileEl.showModal(); drawProfile(); pp.refresh(); };
  $('profileButton').onclick = () => { pp.openProfile(); $('profileButton').blur(); };
  return pp;
}
