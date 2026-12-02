import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stationLine } from '../parked.js';

const list = [['Kiss FM', 'https://a'], ['Magic FM', 'https://b'], ['Rock FM', 'https://c']];

test('a playing station is on air, in the list, and tuned', () => {
  assert.deepEqual(stationLine({ status: 'playing', title: 'Kiss FM', index: 2, list }), {
    title: 'Kiss FM', live: 'On air', note: 'On air · 3 of 3', tag: 'Playing', status: 'playing', tuned: true,
  });
});

test('tuning, searching and errors say what the radio is doing', () => {
  assert.deepEqual(stationLine({ status: 'tuning', title: 'Magic FM', index: 1, list }), {
    title: 'Magic FM', live: 'Tuning', note: 'Tuning…', tag: 'Tuning…', status: 'tuning', tuned: true,
  });
  assert.equal(stationLine({ status: 'searching', list: [] }).note, 'Searching for stations…');
  assert.equal(stationLine({ status: 'error', title: 'Rock FM', index: 2, list }).note, 'No signal — try another station');
  assert.equal(stationLine({ status: 'empty', list: [] }).note, 'No stations found here');
});

test('off shows the station count and nothing is tuned yet', () => {
  assert.deepEqual(stationLine({ status: 'off', title: 'Radio off', index: -1, list }), {
    title: 'Radio off', live: 'Radio off', note: '3 stations · press Q to tune', tag: '', status: 'off', tuned: false,
  });
});

test('a missing state is a safe radio off', () => {
  assert.deepEqual(stationLine(), {
    title: 'Radio off', live: 'Radio off', note: 'Pick a station', tag: '', status: 'off', tuned: false,
  });
});
