// The skill layer on the real-map page: near misses with traffic, drifts and clean corners build a combo, which banks
// into the wallet when it runs out (a little cash, capped) or is lost on any contact or red light. Pure: the page passes
// in the car, the traffic and what happened this frame.
export const WINDOW = 3; // s: how long a combo waits for the next trick
export const MAX_MULT = 5, MAX_PAY = 15; // a combo's multiplier, and the most one combo pays ($)
export const PER_DOLLAR = 100; // points
export const BUDGET0 = 5, REFILL = 15; // $ at the start; s of driving per $ the pocket refills (to MAX_PAY at most)
export const NEAR = { gap: 1.2, rel: 40 / 3.6, own: 5, again: 5 }; // m between bodies, m/s relative, m/s own speed, s before the same car counts again
export const DRIFT_MIN = 0.25, DRIFT_END = 0.15, DRIFT_SPEED = 25 / 3.6, DRIFT_CAP = 6; // rad, rad, m/s, s of one drift that score
export const CORNER = { share: 0.7, turn: Math.PI / 3, slip: 0.1, settle: 0.4 }; // of the grip limit, rad turned, rad of slip at most, s to end

const HALF_L = 2.25, HALF_W = 0.9, OWN_W = 0.88; // a traffic car's half length and width; the player's half width
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Points for a near miss: closer and faster score more, an oncoming car half as much again.
export const nearPoints = (gap, rel, oncoming) => Math.round((40 + 110 * Math.max(0, 1 - gap / NEAR.gap)) * Math.min(2, rel / NEAR.rel) * (oncoming ? 1.5 : 1));
// What a banked combo pays: $1 a hundred points, at most MAX_PAY, and no more than the pocket holds.
export const comboPay = (total, budget) => Math.max(0, Math.min(MAX_PAY, Math.floor(total / PER_DOLLAR), Math.floor(budget)));

export function comboTracker({ budget = BUDGET0 } = {}) {
  const seen = new WeakMap(); // traffic car → { side, gap, t } while it is near
  let combo = null, t = 0, last = null, h0 = null, label = '', labelT = 0;
  const drift = { on: false, t: 0, calm: 0 }, corner = { on: false, turned: 0, dirty: false, calm: 0 };
  const start = () => combo ??= { points: 0, mult: 1, tricks: 0, kind: '', bar: WINDOW, streak: 0 };
  function trick(kind, points, text) {
    start();
    combo.mult = Math.min(MAX_MULT, combo.mult + (combo.kind && kind !== combo.kind || (combo.tricks + 1) % 3 === 0 ? 1 : 0));
    combo.tricks++; combo.kind = kind; combo.points += points; combo.bar = WINDOW; label = text; labelT = 1;
  }
  const drop = () => { combo = null; drift.on = corner.on = false; };
  function end(lost) {
    const c = combo; drop();
    if (lost) return { lost, points: Math.round(c.points * c.mult) };
    const total = Math.round(c.points * c.mult), pay = comboPay(total, budget);
    budget -= pay;
    return { banked: { points: total, mult: c.mult, pay } };
  }
  return {
    get combo() { return combo && { ...combo, label: drift.on ? 'DRIFT ' + Math.round(Math.abs(drift.slip) * 180 / Math.PI) + '°' : labelT > 0 ? label : '', total: Math.round(combo.points * combo.mult), share: combo.bar / WINDOW }; },
    get budget() { return budget; },
    // car: { pos: { x, z }, h, v, slip }; cars: the traffic around it ({ x, z, h, v }, other players' with human: true);
    // ctx: { on (false in a race or with a passenger), road (on a carriageway), limit (the tyres' sideways grip, m/s²), hb, foul
    // ('Crash', 'Scrape', 'Red light', 'Pedestrian' or '') }. Returns { banked } or { lost } when a combo ends, else null.
    step(dt, car, cars, { on = true, road = true, limit = 15, hb = false, foul = '' } = {}) {
      t += dt; labelT -= dt;
      budget = Math.min(MAX_PAY, budget + dt / REFILL);
      const { x, z } = car.pos, jumped = last && Math.hypot(x - last.x, z - last.z) > 10; // (a reset or a crossing: start afresh)
      const yaw = h0 === null || jumped ? 0 : wrap(car.h - h0) / dt; last = { x, z }; h0 = car.h;
      if (!on || jumped) { drop(); return null; }
      if (combo && foul) return end(foul);
      if (foul) { corner.on = false; return null; }
      const v = Math.abs(car.v), c = Math.cos(car.h), s = Math.sin(car.h);
      // near misses: a traffic car passing from ahead to behind (or back) within NEAR.gap of the body, untouched
      if (v > NEAR.own) for (const o of cars) {
        if (o.human) continue;
        const dx = o.x - x, dz = o.z - z; if (dx * dx + dz * dz > 100) { seen.delete(o); continue; }
        const along = dx * c - dz * s, lat = dx * s + dz * c, dh = o.h - car.h;
        const gap = Math.abs(lat) - OWN_W - HALF_W * Math.abs(Math.cos(dh)) - HALF_L * Math.abs(Math.sin(dh));
        let m = seen.get(o); if (!m) seen.set(o, m = { side: Math.sign(along), gap: Infinity, t: -Infinity });
        if (Math.abs(along) < 2.2 + HALF_L) m.gap = Math.min(m.gap, gap);
        const side = Math.sign(along);
        if (side && side !== m.side) {
          const rel = Math.hypot(car.v * c - o.v * Math.cos(o.h), car.v * s - o.v * Math.sin(o.h));
          if (m.gap > 0 && m.gap < NEAR.gap && rel >= NEAR.rel && t - m.t > NEAR.again) { m.t = t; trick('near', nearPoints(m.gap, rel, Math.cos(dh) < -0.5), 'NEAR MISS'); }
          m.side = side; m.gap = Infinity;
        }
      }
      // drifts: the body well off its path at speed, on the road; points by angle and speed for DRIFT_CAP seconds
      const sliding = road && v >= DRIFT_SPEED && Math.abs(car.slip) > (drift.on ? DRIFT_END : DRIFT_MIN);
      let fed = false; // (a drift keeps the combo going only while it still scores)
      if (sliding) {
        drift.calm = 0; drift.slip = car.slip;
        if (!drift.on) { drift.on = true; drift.t = 0; trick('drift', 0, ''); }
        if ((drift.t += dt) <= DRIFT_CAP) { combo.points += 0.1 * Math.abs(car.slip) * 180 / Math.PI * v * dt; combo.bar = WINDOW; fed = true; }
      } else if (drift.on && (drift.calm += dt) > 0.5) drift.on = false;
      // clean corners: a real turn taken near the grip limit with no slide, no handbrake and no contact
      const hard = v > NEAR.own && Math.abs(v * yaw) > CORNER.share * limit;
      if (hard) {
        if (!corner.on) Object.assign(corner, { on: true, turned: 0, dirty: false });
        corner.calm = 0; corner.turned += Math.abs(yaw) * dt;
      }
      if (corner.on) {
        corner.dirty ||= hb || Math.abs(car.slip) > CORNER.slip || !road;
        if (!hard && (corner.calm += dt) > CORNER.settle) {
          corner.on = false;
          if (corner.turned >= CORNER.turn && !corner.dirty) { const n = (combo?.streak ?? 0) + 1; trick('corner', 60 * Math.min(n, 5), n > 1 ? 'CLEAN CORNER ×' + n : 'CLEAN CORNER'); combo.streak = n; }
        }
      }
      if (!combo) return null;
      if (!fed) combo.bar -= dt;
      if (combo.bar <= 0 || v < 5 / 3.6) return end('');
      return null;
    }
  };
}
