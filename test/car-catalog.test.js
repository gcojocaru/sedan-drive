import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARS, carOf, carType, colourOf, carProps, carSpec, carStats, carVoice, STARTER, carPrice, readCars, ownedCar, buyCar } from '../car-catalog.js';

// The material names in a .glb, read from its JSON chunk (enough to check a car names its paint right).
const glbMaterials = url => {
  const b = readFileSync(new URL('../' + url, import.meta.url));
  for (let o = 12; o + 8 <= b.length;) {
    const len = b.readUInt32LE(o); if (b.toString('ascii', o + 4, o + 8) === 'JSON')
      return (JSON.parse(b.toString('utf8', o + 8, o + 8 + len)).materials ?? []).map(m => m.name);
    o += 8 + len;
  }
  return [];
};

test('every car is named, numbered and painted, with sound driving props', () => {
  assert.equal(new Set(CARS.map(c => c.id)).size, CARS.length); // the ids are unique
  CARS.forEach((c, i) => {
    assert.ok(c.id && c.name, 'has an id and a name');
    assert.equal(carOf(c.id), c); assert.equal(carType(c.id), i); assert.equal(colourOf(i), c.colour);
    const p = carProps(c.id);
    assert.ok(p.power > 0 && p.power <= 2, 'an engine factor');
    assert.ok(p.top >= 20 && p.top <= 60, 'a top speed clamp in m/s');
    assert.ok(p.brake >= 0.7 && p.brake <= 1.5, 'a brake factor');
  });
});

test('every model car names a paint material its .glb really has', () => {
  for (const c of CARS) if (c.kind === 'glb') {
    assert.ok(c.paint, c.id + ' names its body material');
    const re = new RegExp(c.paint, 'i'), names = glbMaterials(c.url);
    assert.ok(names.some(n => re.test(n)), c.id + ': ' + c.paint + ' matches none of ' + names.join(', '));
  }
});

test('an unknown car drives like the sedan, the stock car', () => {
  assert.deepEqual(carProps('nope'), { power: 1, top: 50, brake: 1 });
  assert.deepEqual(carProps('sedan'), carProps('nope'));
});

test('the cars differ: the Volvo pulls harder than the tired old VAZ', () => {
  assert.ok(carProps('volvo').power > carProps('sedan').power);
  assert.ok(carProps('volvo').brake > carProps('vaz').brake);
  assert.ok(carProps('vaz').power < carProps('sedan').power && carProps('vaz').top < carProps('sedan').top);
});

test('every car has rated figures: an engine, horsepower, torque and 0–100', () => {
  CARS.forEach(c => {
    const s = c.stats;
    assert.ok(s.engine, c.id + ' is named');
    assert.ok(s.hp >= 60 && s.hp <= 400, 'a plausible horsepower');
    assert.ok(s.nm >= 80 && s.nm <= 500, 'a plausible torque');
    assert.ok(s.nought >= 5 && s.nought <= 25, 'a plausible 0–100');
    assert.match(carStats(c.id), /^.+ · \d+ hp · \d+ Nm · 0–100 km\/h in \d+(\.\d+)? s$/);
  });
});

test('the rated horsepower orders the cars the same way the game\'s power does', () => {
  const byHp = [...CARS].sort((a, b) => b.stats.hp - a.stats.hp), byPower = [...CARS].sort((a, b) => carProps(b.id).power - carProps(a.id).power);
  assert.deepEqual(byHp.map(c => c.id), byPower.map(c => c.id));
});

test('every car has an engine voice, and it fits the engine on the spec sheet', () => {
  for (const c of CARS) {
    const v = carVoice(c.id);
    assert.ok(v.cyl === 4 || v.cyl === 5, 'four or five cylinders');
    assert.ok(v.diesel >= 0 && v.diesel <= 1 && v.turbo >= 0 && v.turbo <= 1, 'clatter and turbo in range');
  }
  assert.deepEqual(carVoice('nope'), { cyl: 4, diesel: 0, rough: undefined, cutoff: undefined, turbo: 0 }, 'an unknown car sounds like the stock sedan');
  assert.equal(carVoice('volvo').cyl, 5); assert.ok(carVoice('volvo').turbo > 0, 'the only whistle is the Volvo\'s turbo');
  assert.ok(carVoice('skoda').diesel > carVoice('dacia').diesel, 'the old TDI clatters harder than the modern dCi');
  assert.ok(carVoice('vaz').rough > carVoice('mazda').rough, 'the old four rattles; the modern one is refined');
  assert.ok((carVoice('skoda').diesel > 0) === /dCi|TDI/.test(carStats('skoda')), 'the diesels are the ones the spec sheet says');
});

test('the picker line words the engine, the brakes and the rated top speed', () => {
  for (const c of CARS) assert.match(carSpec(c.id), / engine, (strong|good|average|soft) brakes, top speed \d+ km\/h$/);
  assert.equal(carSpec('vaz'), 'Tired engine, soft brakes, top speed 140 km/h');
  assert.equal(carSpec('volvo'), 'Strong engine, strong brakes, top speed 198 km/h');
  assert.equal(carStats('volvo'), '2.5 turbo five · 300 hp · 400 Nm · 0–100 km/h in 5.8 s');
  assert.equal(carStats('vaz'), '1.2 · 62 hp · 87 Nm · 0–100 km/h in 20 s');
});

test('the starter cars are free and the rest cost more the more power they have', () => {
  assert.deepEqual(STARTER, ['sedan', 'vaz']);
  const sold = CARS.filter(c => c.price).sort((a, b) => a.price - b.price);
  assert.ok(sold.length >= 4);
  for (let i = 1; i < sold.length; i++) assert.ok(sold[i].props.power > sold[i - 1].props.power, sold[i].id + ' costs more than ' + sold[i - 1].id + ' but is weaker');
  assert.equal(carPrice('volvo'), Math.max(...CARS.map(c => carPrice(c.id))), 'the Volvo is the top goal');
  assert.equal(carPrice('nope'), 0);
});

test('a save from before cars were sold keeps the car selected then; a saved list is cleaned', () => {
  assert.deepEqual(readCars(undefined, 'volvo'), ['sedan', 'vaz', 'volvo']);
  assert.deepEqual(readCars(undefined, null), ['sedan', 'vaz']);
  assert.deepEqual(readCars(undefined, 'gone'), ['sedan', 'vaz']);
  assert.deepEqual(readCars(['mazda', 'mazda', 'gone', 7], 'volvo'), ['sedan', 'vaz', 'mazda'], 'a list wins over the selection');
});

test('a locked car is not driven: the sedan stands in', () => {
  const owned = readCars([]);
  assert.equal(ownedCar(owned, 'vaz'), 'vaz');
  assert.equal(ownedCar(owned, 'volvo'), 'sedan');
  assert.equal(ownedCar([...owned, 'volvo'], 'volvo'), 'volvo');
  assert.equal(ownedCar(owned, 'gone'), 'sedan');
});

test('buying a car takes its price from the cash, once', () => {
  const owned = readCars([]), wallet = { cash: 500, earned: 900, jobs: 12 };
  assert.deepEqual(buyCar(owned, wallet, 'dacia'), { cars: [...owned, 'dacia'], wallet: { cash: 100, earned: 900, jobs: 12 }, cost: 400 });
  assert.equal(buyCar(owned, wallet, 'skoda'), null, 'short of cash');
  assert.equal(buyCar([...owned, 'dacia'], wallet, 'dacia'), null, 'already owned');
  assert.equal(buyCar(owned, wallet, 'sedan'), null, 'a starter is owned already');
  assert.equal(buyCar(owned, wallet, 'gone'), null);
});
