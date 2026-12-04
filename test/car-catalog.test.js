import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARS, carOf, carType, colourOf, carProps, carSpec, carStats, carVoice, STARTER, carPrice, readCars, ownedCar, buyCar } from '../car-catalog.js';
import { step } from '../drive-core.js';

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
    assert.ok(p.grip >= 0.85 && p.grip <= 1.15 && p.steer >= 0.75 && p.steer <= 1.2 && p.roll >= 0.7 && p.roll <= 1.7, c.id + ': handling noticeable, not punishing');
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
  assert.deepEqual(carProps('nope'), { power: 1, top: 50, brake: 1, grip: 1, steer: 1, roll: 1 });
  assert.deepEqual(carProps('sedan'), carProps('nope'));
  const broken = CARS[0].props; CARS[0].props = { ...broken, grip: NaN, steer: -1, roll: 'x' };
  try { assert.deepEqual([carProps('sedan').grip, carProps('sedan').steer, carProps('sedan').roll], [1, 1, 1], 'a broken factor drives stock'); }
  finally { CARS[0].props = broken; }
});

test('the cars differ: the Volvo pulls harder than the tired old VAZ', () => {
  assert.ok(carProps('volvo').power > carProps('sedan').power);
  assert.ok(carProps('volvo').brake > carProps('vaz').brake);
  assert.ok(carProps('vaz').power < carProps('sedan').power && carProps('vaz').top < carProps('sedan').top);
});

test('each car handles like itself: the Volvo grips and turns in sharpest, the Mazda leans most, the VAZ is slow to turn', () => {
  const P = Object.fromEntries(CARS.map(c => [c.id, carProps(c.id)])), most = k => CARS.reduce((a, c) => P[c.id][k] > P[a.id][k] ? c : a).id, least = k => CARS.reduce((a, c) => P[c.id][k] < P[a.id][k] ? c : a).id;
  assert.equal(most('grip'), 'volvo'); assert.equal(most('steer'), 'volvo'); assert.equal(least('roll'), 'volvo');
  assert.equal(most('roll'), 'mazda'); assert.ok(P.mazda.grip < 1, 'the SUV grips less');
  assert.equal(least('steer'), 'vaz'); assert.equal(least('grip'), 'vaz'); assert.ok(P.vaz.roll > 1, 'soft and slow');
  for (const id of ['skoda', 'dacia']) for (const k of ['grip', 'steer', 'roll']) assert.ok(P[id][k] > P[least(k)][k] && P[id][k] < P[most(k)][k], id + ' ' + k + ' in between');
});

test('the 0–100 shown is what the car does in the game, and the stronger engine is the quicker car', () => {
  const dt = 1 / 60, nought = id => {
    const p = carProps(id), st = { pos: { x: 0, z: 0 }, h: 0, v: 0, steer: 0, spin: 0, roll: 0, pitch: 0 }; let t = 0;
    while (st.v < 100 / 3.6 && t < 30) { step(st, { up: true }, dt, { vmax: p.top, drag: 0.002, air: 0.0002, grip: 1 }, { power: 7.4 * p.power, idle: 0.5, vtop: p.top, brake: p.brake, grip: p.grip, steer: p.steer, roll: p.roll }); t += dt; }
    return t; // (as drive-map.js drives it on a smooth road: the car's rated top, little aero drag)
  };
  for (const c of CARS) assert.ok(Math.abs(nought(c.id) - c.stats.nought) < 0.1, c.id + ': shows ' + c.stats.nought + ' s, does ' + nought(c.id).toFixed(2));
  const byPower = [...CARS].sort((a, b) => carProps(b.id).power - carProps(a.id).power).map(c => c.id), byTime = [...CARS].sort((a, b) => a.stats.nought - b.stats.nought).map(c => c.id);
  assert.deepEqual(byTime, byPower);
});

test('every car has rated figures: an engine, horsepower, torque and 0–100', () => {
  CARS.forEach(c => {
    const s = c.stats;
    assert.ok(s.engine, c.id + ' is named');
    assert.ok(s.hp >= 60 && s.hp <= 400, 'a plausible horsepower');
    assert.ok(s.nm >= 80 && s.nm <= 500, 'a plausible torque');
    assert.ok(s.nought >= 3 && s.nought <= 12, 'a plausible 0–100 in the game');
    assert.match(carStats(c.id), /^.+ · \d+ hp · \d+ Nm · 0–100 km\/h in \d+\.\d s$/);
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

test('the picker line words the engine, the brakes, the handling and the rated top speed', () => {
  for (const c of CARS) assert.match(carSpec(c.id), / engine, (strong|good|average|soft) brakes, (sharp handling|tidy handling|average handling|leans in corners|slow steering), top speed \d+ km\/h$/);
  assert.equal(carSpec('vaz'), 'Tired engine, soft brakes, slow steering, top speed 140 km/h');
  assert.equal(carSpec('volvo'), 'Strong engine, strong brakes, sharp handling, top speed 198 km/h');
  assert.equal(carSpec('mazda'), 'Peppy engine, good brakes, leans in corners, top speed 180 km/h');
  assert.equal(carSpec('sedan'), 'Average engine, average brakes, average handling, top speed 180 km/h');
  assert.equal(carStats('volvo'), '2.5 turbo five · 300 hp · 400 Nm · 0–100 km/h in 4.0 s');
  assert.equal(carStats('vaz'), '1.2 · 62 hp · 87 Nm · 0–100 km/h in 9.5 s');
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
