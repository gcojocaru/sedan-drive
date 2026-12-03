import test from 'node:test';
import assert from 'node:assert/strict';
import { racePanel } from '../race-panel.js';

test('the grid updates model ratings as cars arrive and clears the comparison at the start', t => {
  globalThis.document = {head: {appendChild: el => el}, createElement: () => ({})};
  t.after(() => { delete globalThis.document; });
  const root = {addEventListener() {}}, panel = racePanel(root);
  const race = {phase:'ready', course:{name:'Bridge Sprint', metres:400}, shared:true};
  const me = {me:true, name:'You', carId:'sedan', engineBonus:25, slot:0};
  const rival = {name:'Lee', slot:1};
  const draw = () => { panel.draw({race, racers:[me, rival]}); return root.innerHTML; };
  assert.match(draw(), /Car unknown/);
  assert.doesNotMatch(draw(), /below the fastest car/);
  rival.carId = 'volvo';
  assert.match(draw(), /Volvo S60 R/);
  assert.match(draw(), /18 km\/h below the fastest car/);
  assert.match(draw(), /\+25% engine power/);
  rival.carId = 'mazda';
  assert.match(draw(), /share the highest rated top speed/);
  rival.carId = 'vaz';
  assert.match(draw(), /40 km\/h above the next car/);
  rival.left = true;
  assert.doesNotMatch(draw(), /above the next car/);
  race.phase = 'racing';
  assert.doesNotMatch(draw(), /rated top speeds|engine power/);
});
