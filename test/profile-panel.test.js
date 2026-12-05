import test from 'node:test';
import assert from 'node:assert/strict';
import { profileView } from '../profile-panel.js';

const save = { name: 'Ana', since: 1000, wallet: { cash: 1234, earned: 5600, jobs: 4 }, squares: { squares: ['1/2', '2/2'], bought: 0 },
  cars: ['sedan', 'vaz'], paidTaxiFares: ['a', 'b'],
  log: [{ t: 1000, pay: 40, stars: 3, taken: 50, allowed: 60, metres: 1800 }, { t: 2000, pay: 90, stars: 2, taken: 70, allowed: 60, metres: 900 }] };
const stat = (v, k) => v.stats.find(s => s[0] === k)[1];

test('the profile words a save: level, the way to the next, where it is kept and the record', () => {
  const v = profileView(save, { saved: 'online', bests: { a: { x: 50, y: 61 }, b: { z: 40 } }, now: 3000 });
  assert.equal(v.name, 'Ana');
  assert.match(v.level, /^Level 2 · Courier$/);
  assert.match(v.next, /^3 deliveries to level 3$/);
  assert.ok(v.progress > 0 && v.progress < 1);
  assert.equal(v.saved, 'Saved online in your profile.');
  assert.equal(stat(v, 'Cash'), '$1,234');
  assert.equal(stat(v, 'On time'), '50%');
  assert.equal(stat(v, 'Average stars'), '2.5 ★');
  assert.equal(stat(v, 'Best pay'), '$90');
  assert.equal(stat(v, 'Longest round'), '1.8 km');
  assert.equal(stat(v, 'Taxi fares'), '2');
  assert.match(stat(v, 'Cars'), /^2 of \d+$/);
  assert.equal(stat(v, 'Map squares'), '2');
  assert.equal(stat(v, 'Course records'), '3');
});

test('a new driver shows dashes, not zeros, for what they have not done yet', () => {
  const v = profileView({ ...save, wallet: { cash: 0, earned: 0, jobs: 0 }, log: [], paidTaxiFares: undefined }, { saved: 'drive' });
  assert.equal(stat(v, 'On time'), '—');
  assert.equal(stat(v, 'Best pay'), '—');
  assert.equal(stat(v, 'Taxi fares'), '0');
  assert.equal(v.saved, 'Not saved: progress lasts for this drive.');
});

test('the profile offers Google sign-in on an anonymous online profile, names the account once linked, and says nothing offline', () => {
  assert.equal(profileView(save, { saved: 'online', account: { email: null } }).signIn, true);
  const linked = profileView(save, { saved: 'online', account: { email: 'ana@example.com' } });
  assert.equal(linked.signIn, false);
  assert.equal(linked.account, 'Signed in with Google as ana@example.com.');
  assert.deepEqual([profileView(save).account, profileView(save).signIn], ['', false]);
});
