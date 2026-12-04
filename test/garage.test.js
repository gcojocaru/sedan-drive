import test from 'node:test';
import assert from 'node:assert/strict';
import { UPGRADES, PAINTS, freshGarage, readGarage, readWallet, earn, price, buy, carTuning } from '../garage.js';
import { garagePanel } from '../garage-panel.js';

const fakeRoot = () => ({ h: '', addEventListener() {}, set innerHTML(v) { this.h = v; }, get innerHTML() { return this.h; } });

test('the wallet starts from earnings kept before the garage, and anything broken starts at zero', () => {
  assert.deepEqual(readWallet(null, { total: 85, jobs: 6 }), { cash: 85, earned: 85, jobs: 6 });
  assert.deepEqual(readWallet({ cash: 10, earned: 85, jobs: 6 }, { total: 85, jobs: 6 }), { cash: 10, earned: 85, jobs: 6 }, 'the wallet wins once there is one');
  for (const junk of [null, 'x', { cash: -5, earned: 1, jobs: 1 }, { cash: NaN }]) assert.deepEqual(readWallet(junk, null), { cash: 0, earned: 0, jobs: 0 });
  const mine = { cash: 40, earned: 90, jobs: 3 }; // what the page holds when storage is blocked or damaged
  assert.equal(readWallet(null, null, mine), mine, 'nothing stored: keep the wallet in hand');
  assert.deepEqual(readWallet({ cash: 70, earned: 120, jobs: 4 }, null, mine), { cash: 70, earned: 120, jobs: 4 }, 'another tab earned: take its wallet');
  assert.deepEqual(earn({ cash: 10, earned: 85, jobs: 6 }, 14), { cash: 24, earned: 99, jobs: 7 });
});

test('upgrades are bought a level at a time while there is money, up to the last level', () => {
  let garage = freshGarage(), wallet = { cash: 1000, earned: 1000, jobs: 50 };
  assert.equal(buy(garage, { ...wallet, cash: 59 }, 'engine'), null, "can't afford it");
  const spent = [];
  for (let i = 0; i < UPGRADES.engine.levels.length; i++) { spent.push(price(garage, 'engine')); ({ garage, wallet } = buy(garage, wallet, 'engine')); }
  assert.deepEqual(spent, UPGRADES.engine.levels.map(l => l[0]));
  assert.equal(garage.levels.engine, 3);
  assert.equal(wallet.cash, 1000 - spent.reduce((a, b) => a + b));
  assert.equal(price(garage, 'engine'), null);
  assert.equal(buy(garage, wallet, 'engine'), null, 'nothing past the last level');
  assert.equal(buy(garage, wallet, 'rocket'), null, 'nor anything not on sale');
  assert.equal(freshGarage().levels.engine, 0, 'buying never changes the garage it was given');
});

test('paint is bought once, then put back on for nothing', () => {
  let garage = freshGarage(), wallet = { cash: 100, earned: 100, jobs: 5 };
  assert.equal(price(garage, 'factory'), 0);
  ({ garage, wallet } = buy(garage, wallet, 'yellow'));
  assert.equal(garage.paint, 'yellow'); assert.equal(wallet.cash, 40);
  ({ garage, wallet } = buy(garage, wallet, 'factory'));
  assert.equal(garage.paint, 'factory'); assert.equal(wallet.cash, 40);
  ({ garage, wallet } = buy(garage, wallet, 'yellow'));
  assert.equal(garage.paint, 'yellow'); assert.equal(wallet.cash, 40, 'already ours');
  assert.equal(carTuning(garage).paint, PAINTS.find(p => p[0] === 'yellow')[2]);
  assert.equal(carTuning(freshGarage()).paint, null, 'factory paint is the car\'s own');
});

test('a stored garage is checked before use', () => {
  const g = readGarage({ levels: { engine: 9, brakes: -1, tyres: 1.5, padding: 2, nitro: 3 }, paints: ['navy', 'gold'], paint: 'gold' });
  assert.deepEqual(g.levels, { engine: 3, brakes: 0, tyres: 0, padding: 2 });
  assert.deepEqual(g.paints, ['factory', 'navy']);
  assert.equal(g.paint, 'factory', 'not a paint we own');
  assert.deepEqual(readGarage('junk'), freshGarage());
  const held = { ...freshGarage(), paint: 'factory', levels: { engine: 2, brakes: 0, tyres: 0, padding: 0 } };
  assert.equal(readGarage(null, held), held, 'nothing stored: keep the garage in hand');
});

test('what the upgrades do to the car', () => {
  const stock = carTuning(freshGarage()), full = carTuning({ ...freshGarage(), levels: { engine: 3, brakes: 2, tyres: 3, padding: 2 } });
  assert.deepEqual([stock.power, stock.brake, stock.cushion], [1, 1, 1]);
  assert.ok(full.power > 1.3 && full.brake > 1.2 && full.cushion < 0.5);
  assert.equal(full.grip(1), 1, 'tyres change nothing on a dry road');
  assert.equal(stock.grip(0.6), 0.6);
  assert.ok(Math.abs(full.grip(0.6) - 0.84) < 1e-9, 'the best tyres lose 60% less grip in the wet');
});

test('the garage dialog heads with the driven car and its stats', () => {
  const root = fakeRoot();
  garagePanel(root, () => {}, 'volvo').draw(freshGarage(), { cash: 0, earned: 0, jobs: 0 });
  assert.match(root.h, /<p class="garage-car"><strong>Volvo S60 R<\/strong>/);
  assert.match(root.h, /<span class="garage-paint"><i style="background:transparent"><\/i>Factory<\/span>/, 'the paint it wears, a chip');
  assert.match(root.h, /Strong engine, strong brakes, sharp handling, top speed 198 km\/h/);
  assert.match(root.h, /2\.5 turbo five · 300 hp · 400 Nm · 0–100 km\/h in 4\.0 s/);
  assert.ok(root.h.indexOf('garage-car') < root.h.indexOf('garage-cash'), 'the car sits above the cash');
  assert.match(root.h, /<h3>Upgrades<\/h3>/);
  assert.match(root.h, /Deliver parcels \(J\) to earn/, 'no deliveries yet: a hint instead of earnings');
  const earning = fakeRoot(); garagePanel(earning, () => {}, 'volvo').draw(freshGarage(), { cash: 120, earned: 240, jobs: 3 });
  assert.doesNotMatch(earning.h, /Deliver parcels \(J\)/); assert.match(earning.h, /earned in 3 deliveries/);
  const bare = fakeRoot(); garagePanel(bare, () => {}).draw(freshGarage(), { cash: 0, earned: 0, jobs: 0 });
  assert.doesNotMatch(bare.h, /garage-car/); assert.doesNotMatch(bare.h, /garage-stats/); assert.match(bare.h, /to spend/); // no car given: no header, the shop as before
});

test('the stat bars show the car now, and the next level ghosted beyond it', () => {
  const rich = { cash: 9999, earned: 0, jobs: 0 }, root = fakeRoot();
  garagePanel(root, () => {}, 'volvo').draw(freshGarage(), { cash: 0, earned: 0, jobs: 0 });
  assert.match(root.h, /<em>Power<\/em>/);
  assert.match(root.h, /×1\.50/, 'the Volvo stock power');
  assert.match(root.h, /×1\.25/, 'stock brakes');
  assert.match(root.h, /198 km\/h/, 'rated top');
  assert.match(root.h, />67%<\/small>/, 'stock wet grip: the Volvo\'s own grip (×1.12) times what stock tyres keep in the rain');
  assert.match(root.h, /<em>Cornering<\/em>.*×1\.12.*<em>Steering<\/em>.*×1\.15/, 'its handling, which no upgrade feeds');
  assert.ok((root.h.match(/class="nx"/g) || []).length === 3, 'engine, brakes and tyres each ghost their next level');
  assert.match(root.h, /title="Power — stock ×1\.50"/, 'the tick is titled with the stock figure');
  assert.match(root.h, /<b style="width:71%"><\/b><u style="left:71%"/, 'nothing fitted: the stock tick sits at the fill\'s end');
  let g = freshGarage(), bought;
  while ((bought = buy(g, rich, 'engine'))) g = bought.garage; // the engine fitted right out
  const maxed = fakeRoot(); garagePanel(maxed, () => {}, 'volvo').draw(g, { cash: 0, earned: 0, jobs: 0 });
  assert.match(maxed.h, /×2\.10/, 'three engine levels: 1.5 × 1.4');
  assert.match(maxed.h, /<b style="width:100%"><\/b><u style="left:71%"/, 'the fill grows right past where the stock car sits');
  assert.ok((maxed.h.match(/class="nx"/g) || []).length === 2, 'the engine\'s ghost is gone once it is maxed');
  assert.ok(root.h.indexOf('garage-stats') < root.h.indexOf('garage-paint'), 'the bars sit above the paint chip');
  for (const [key, badge] of [['engine', 'EN'], ['brakes', 'BR'], ['tyres', 'TY'], ['padding', 'CP']])
    assert.match(root.h, new RegExp('class="badge b-' + key + '"[^>]*>' + badge), 'each part behind its badge');
});

test('previewing a catalog car shows its stats and the action for its ownership and price', () => {
  const root = fakeRoot(), owned = ['sedan', 'vaz'], garage = freshGarage();
  const panel = garagePanel(root, () => assert.fail('Preview must not spend money or switch cars'), 'sedan');
  const draw = (id, cash) => panel.draw(garage, { cash, earned: cash, jobs: 1 }, owned, id);
  draw('volvo', 20);
  assert.match(root.h, /Volvo S60 R/);
  assert.match(root.h, /data-item="car:volvo" disabled>Buy · \$10000/);
  draw('volvo', 10000);
  assert.match(root.h, /data-item="car:volvo">Buy · \$10000/);
  draw('vaz', 0);
  assert.match(root.h, /data-item="car:vaz">Drive</);
  draw('sedan', 0);
  assert.match(root.h, /data-item="car:sedan" disabled>Driving</);
});
