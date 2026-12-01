import test from 'node:test';
import assert from 'node:assert/strict';
import { gaugeAt, MAX_KMH, SWEEP, SEGMENTS, speedoStyle } from '../speedo.js';

test('the needle sits at rest, mid-scale and the top of the dial', () => {
  assert.deepEqual(gaugeAt(0), { pct: 0, angle: 0, lit: 0 });
  const mid = gaugeAt(MAX_KMH / 2);
  assert.equal(mid.pct, 0.5);
  assert.equal(mid.angle, SWEEP / 2);
  assert.equal(mid.lit, SEGMENTS / 2);
  const top = gaugeAt(MAX_KMH);
  assert.deepEqual(top, { pct: 1, angle: SWEEP, lit: SEGMENTS });
});

test('reverse speed fills the dial the same way, and faster than the dial goes no further', () => {
  assert.deepEqual(gaugeAt(-60), gaugeAt(60));
  assert.deepEqual(gaugeAt(MAX_KMH * 3), gaugeAt(MAX_KMH));
});

test('the scale can be set for another dial', () => {
  assert.deepEqual(gaugeAt(50, 100), { pct: 0.5, angle: SWEEP / 2, lit: SEGMENTS / 2 });
});

test('the saved look is retro or modern, and anything else falls back to modern', () => {
  assert.equal(speedoStyle('retro'), 'retro');
  assert.equal(speedoStyle('modern'), 'modern');
  for (const junk of [null, undefined, '', 'Retro', 1, {}, ['retro']]) assert.equal(speedoStyle(junk), 'modern');
});
