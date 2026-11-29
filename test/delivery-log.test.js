import test from 'node:test';
import assert from 'node:assert/strict';
import { readLog, logDelivery, logStats, dayOf, LOG } from '../delivery-log.js';

const receipt = (total, taken, allowed, extra = {}) => ({ total, taken, allowed, metres: 812.4, drops: 2, kind: 'fragile', fined: [], ...extra });
const DAY = 864e5, NOW = new Date(2026, 10, 29, 15).getTime();

test('the log keeps whole entries, oldest first, at most 200', () => {
  assert.deepEqual(readLog(null), []);
  const good = { t: 1, pay: 20, stars: 2, taken: 60, allowed: 90 };
  assert.deepEqual(readLog([good, { ...good, stars: 4 }, { ...good, pay: -1 }, null, 'x']), [good]);
  let log = []; for (let i = 0; i < LOG + 5; i++) log = logDelivery(log, receipt(i, 50, 60), 1, i);
  assert.equal(log.length, LOG); assert.equal(log[0].pay, 5, 'the oldest go first');
  assert.deepEqual(log.at(-1), { t: LOG + 4, pay: LOG + 4, stars: 1, taken: 50, allowed: 60, metres: 812, drops: 2, kind: 'fragile', fined: 0 });
});

test('the dashboard: on time, stars, best pay, longest round, 3-star streak, pay per day', () => {
  let log = [];
  log = logDelivery(log, receipt(30, 100, 90, { metres: 1500, fined: ['red light'] }), 1, NOW - 3 * DAY); // late, a fine
  log = logDelivery(log, receipt(80, 60, 90), 3, NOW - DAY);
  log = logDelivery(log, receipt(50, 70, 90), 2, NOW - DAY + 1000);
  log = logDelivery(log, receipt(64, 40, 90), 3, NOW - 2000);
  log = logDelivery(log, receipt(70, 45, 90), 3, NOW - 1000);
  const s = logStats(log, NOW);
  assert.equal(s.n, 5); assert.equal(s.onTime, 0.8); assert.equal(s.stars, 12 / 5);
  assert.equal(s.bestPay, 80); assert.equal(s.longest, 1500); assert.equal(s.streak, 2);
  assert.equal(s.days.length, 14); assert.equal(s.days.at(-1).day, dayOf(NOW));
  assert.deepEqual(s.days.at(-1), { day: dayOf(NOW), pay: 134, n: 2 });
  assert.deepEqual(s.days.at(-2), { day: dayOf(NOW - DAY), pay: 130, n: 2 });
  assert.equal(s.days.at(-4).pay, 30);
  assert.deepEqual(logStats([], NOW), { n: 0, onTime: 0, stars: 0, bestPay: 0, longest: 0, streak: 0, days: s.days.map(d => ({ ...d, pay: 0, n: 0 })) });
});
