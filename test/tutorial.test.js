import test from 'node:test';
import assert from 'node:assert/strict';
import { createTutorial, tutorialNeeded, TUTORIAL } from '../tutorial.js';

const base = { dt: 1.3, speed: 0, moved: 0, braked: false, handbraked: false, phase: 'idle', delivered: false, garageOpened: false, touch: false };

test('tutorialNeeded only for a brand new player who has not seen it', () => {
  assert.equal(tutorialNeeded({ jobs: 0, seen: false }), true);
  assert.equal(tutorialNeeded({ jobs: 1, seen: false }), false);
  assert.equal(tutorialNeeded({ jobs: 0, seen: true }), false);
});

test('walks through the scripted first job in order', () => {
  const t = createTutorial();
  const first = t.step(base); // shows gas
  assert.equal(first.type, 'show'); assert.equal(first.id, 'gas');
  assert.equal(t.step({ ...base, dt: 0.2, moved: 5 }), null, 'no repeat, not done');
  const brake = t.step({ ...base, moved: 25 }); // moved enough -> advance to brake
  assert.equal(brake.id, 'brake');
  const hb = t.step({ ...base, braked: true });
  assert.equal(hb.id, 'handbrake');
  const route = t.step({ ...base, handbraked: true });
  assert.equal(route.id, 'route');
  const unload = t.step({ ...base, phase: 'dropoff' });
  assert.equal(unload.id, 'unload');
  const garage = t.step({ ...base, delivered: true });
  assert.equal(garage.id, 'garage');
  const done = t.step({ ...base, garageOpened: true });
  assert.equal(done.type, 'done');
  assert.equal(t.active, false);
});

test('touch wording is used on touch devices', () => {
  const t = createTutorial();
  const first = t.step({ ...base, touch: true });
  assert.match(first.text, /Gas/);
});

test('handbrake and route steps can be skipped by delivery progress', () => {
  const t = createTutorial();
  t.step(base); t.step({ ...base, moved: 25 }); // gas -> brake
  t.step({ ...base, braked: true }); // -> handbrake
  const out = t.step({ ...base, delivered: true }); // handbrake done (delivered) -> advances to route
  assert.equal(out.id, 'route');
  const unload = t.step({ ...base, delivered: true }); // route done (delivered) -> advances to unload
  assert.equal(unload.id, 'unload');
});
