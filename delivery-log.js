// The delivery log on the real-map page: the last LOG deliveries, kept for the City panel's dashboard (city-panel.js).
// player-progress.js saves each entry with its payout. An entry is { t (ms), pay, stars (0–3), taken, allowed (s),
// metres (the round's length), drops, kind (delivery.js CARGO), fined (how many fines) }.
export const LOG = 200;

const ok = v => Number.isFinite(v) && v >= 0;
// stored data → the entries that are whole, oldest first, the last LOG of them
export function readLog(stored) {
  if (!Array.isArray(stored)) return [];
  return stored.filter(e => e && ok(e.t) && ok(e.pay) && Number.isInteger(e.stars) && e.stars <= 3 && e.stars >= 0 && ok(e.taken) && ok(e.allowed)).slice(-LOG);
}
// a delivery made (receipt: delivery.js, at `t` ms, worth `stars`) → the log with it at the end
export const logDelivery = (log, receipt, stars, t) => [...log, {
  t, pay: receipt.total, stars, taken: Math.round(receipt.taken), allowed: receipt.allowed, metres: Math.round(receipt.metres || 0),
  drops: receipt.drops || 1, kind: receipt.kind || 'parcel', fined: (receipt.fined || []).length }].slice(-LOG);

const pad = n => String(n).padStart(2, '0');
// the local calendar day of `t` ms, 'YYYY-MM-DD'
export const dayOf = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };

// The dashboard's numbers: { n, onTime (share delivered within the time allowed), stars (average), bestPay, longest
// (m), streak (3-star deliveries in a row up to the latest), days: [{ day, pay, n }] for the `days` days up to `now` }
export function logStats(log, now, days = 14) {
  const n = log.length, sum = f => log.reduce((s, e) => s + f(e), 0);
  let streak = 0; for (let i = n - 1; i >= 0 && log[i].stars === 3; i--) streak++;
  const byDay = new Map();
  for (let i = days - 1; i >= 0; i--) { const d = new Date(now); d.setDate(d.getDate() - i); byDay.set(dayOf(d.getTime()), { day: dayOf(d.getTime()), pay: 0, n: 0 }); }
  for (const e of log) { const d = byDay.get(dayOf(e.t)); if (d) { d.pay += e.pay; d.n++; } }
  return {
    n, onTime: n ? sum(e => e.taken <= e.allowed) / n : 0, stars: n ? sum(e => e.stars) / n : 0,
    bestPay: n ? Math.max(...log.map(e => e.pay)) : 0, longest: n ? Math.max(...log.map(e => e.metres || 0)) : 0, streak, days: [...byDay.values()]
  };
}
