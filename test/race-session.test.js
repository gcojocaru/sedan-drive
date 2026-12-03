import test from 'node:test';
import assert from 'node:assert/strict';
import { raceSession, sharedGate } from '../race-session.js';
import { crossingFraction, finishGate, inviteUrl } from '../race.js';
import { toShared } from '../multiplayer.js';
import { toLatLon } from '../area-tiles.js';

test('a canceled create releases its eventual heat and cannot replace the next race', () => {
  const sent = [], updates = [], errors = [];
  const session = raceSession(() => ({ raceCommand(msg) { sent.push(msg); return true; } }),
    (next, previous) => updates.push([next.round, previous?.round]), e => errors.push(e));
  assert.ok(session.enter({ op: 'create', gate: [0,0,1,0,9] }));
  session.leave();
  assert.equal(session.pending, false);
  assert.equal(session.enter({ op: 'join', heat: 'new' }), false);
  session.receive({ op: 'heat', heat: 'old', round: 1 });
  assert.deepEqual(sent.at(-1), { op: 'leave', heat: 'old', round: 1 });
  assert.deepEqual(updates, []);
  session.receive({ op: 'left', heat: 'old' });
  assert.ok(session.enter({ op: 'join', heat: 'new' }));
  session.receive({ op: 'heat', heat: 'old', round: 1 });
  session.receive({ op: 'heat', heat: 'new', round: 1 });
  session.receive({ op: 'heat', heat: 'new', round: 2 });
  assert.ok(session.action('start'));
  assert.deepEqual(sent.at(-1), { op: 'start', heat: 'new', round: 2 });
  assert.deepEqual(updates, [[1, undefined], [2, 1]]);
  assert.equal(session.disconnect(), true);
  assert.equal(session.heat, null);
  assert.deepEqual(errors, []);
});

test('the relay gate matches the local finish at different map latitudes', () => {
  const c = { a:{x:20,z:30,h:0}, b:{x:123,z:145,h:0}, route:{pts:[[20,30],[123,145]]} };
  const gate = finishGate(c);
  for (const lat of [-48, 0, 52, 75]) {
    const project = (x,z) => { const p = toLatLon({lat,lon:29}, x,z); return toShared(p.lat,p.lon); };
    const [x,z,nx,nz,halfWidth] = sharedGate(gate,project);
    for (const side of [0,8.9,9.1,40]) {
      const point = d => project(gate.x+d*gate.nx-side*gate.nz,gate.z+d*gate.nz+side*gate.nx);
      const fraction = crossingFraction({x,z,nx,nz,halfWidth},...point(-5),...point(5));
      assert.equal(fraction !== null, side < 9);
    }
  }
  const url = new URL(inviteUrl('https://example.test/?host=old#russian-hill',c,'Alex','new'));
  assert.equal(url.searchParams.get('heat'),'new');
  assert.equal(url.searchParams.has('host'),false);
  assert.equal(url.hash,'#russian-hill');
});
