import test from 'node:test';
import assert from 'node:assert/strict';
import { ASPHALT, mappedSurface } from '../road-surfaces.js';
import { step } from '../drive-core.js';
import { groundOf } from '../weather.js';
import { carTuning, freshGarage } from '../garage.js';
import { tyreSound } from '../driving-audio.js';

function brakingDistance(tag, weather = { kind: 'clear' }, tyres = 0) {
  const surface = mappedSurface(tag), garage = freshGarage();
  garage.levels.tyres = tyres;
  const grip = carTuning(garage).grip(groundOf(weather).grip) * surface.grip;
  const road = { vmax: 50, drag: surface.drag, air: 0.0002, grip };
  const tune = { power: 7.4, idle: 0.5, vtop: 50 };
  const car = { pos: { x: 0, z: 0 }, h: 0, v: 50 / 3.6, steer: 0, spin: 0, roll: 0, pitch: 0 };
  for (let frame = 0; frame < 600 && car.v > 0; frame++) step(car, { dn: true }, 1 / 60, road, tune);
  assert.ok(car.v <= 0, 'the sedan stopped');
  return car.pos.x;
}

test('surface tags resolve to supported profiles, with paved handling as the default', () => {
  for (const tag of [undefined, '', 'unpaved', 'paving_stones', 'asphalt']) assert.equal(mappedSurface(tag), ASPHALT);
  for (const tag of ['fine_gravel', 'pebblestone']) assert.equal(mappedSurface(tag), mappedSurface('gravel'));
  for (const tag of ['cobblestone', 'unhewn_cobblestone', 'cobblestone:flattened']) assert.equal(mappedSurface(tag), mappedSurface('sett'));
});

test('a stock sedan braking from 50 km/h distinguishes dry surfaces and retains the wet tyre upgrade', t => {
  const asphalt = brakingDistance('asphalt'), cobbles = brakingDistance('sett'), gravel = brakingDistance('gravel');
  assert.equal(brakingDistance(), asphalt);
  assert.ok(cobbles > asphalt * 1.08 && gravel > cobbles * 1.1);
  const rain = { kind: 'rain', amount: 1 };
  const wet = brakingDistance('gravel', rain), upgraded = brakingDistance('gravel', rain, 3);
  assert.ok(wet > upgraded && upgraded > gravel);
  t.diagnostic(`Dry stopping distances from 50 km/h: asphalt ${asphalt.toFixed(1)} m, setts ${cobbles.toFixed(1)} m, gravel ${gravel.toFixed(1)} m.`);
});

test('gravel crunch and speed-paced cobble joints are audible in both directions and fade under snow', () => {
  const sound = (tag, v = 10, snow = 0) => tyreSound(v, false, { surface: mappedSurface(tag), snow });
  const gravel = sound('gravel'), setts = sound('sett');
  assert.ok(gravel.cutoff > setts.cutoff && gravel.rumble > 0 && !gravel.pulse);
  assert.ok(setts.rumble > 0 && setts.pulse > 0 && sound('sett', 5).pulseRate < setts.pulseRate);
  assert.deepEqual(sound('sett', -10), setts);
  assert.deepEqual(sound('sett', 10, 1), sound('asphalt', 10, 1));
  assert.equal(sound('sett', 0).rumble, 0);
  assert.equal(sound('gravel', 0).rumble, 0);
  assert.deepEqual(sound('asphalt'), tyreSound(10, false));
});
