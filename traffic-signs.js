// Traffic signs as traffic.js minds them (pure, tested): each street's speed limit from its tags, which lanes have a
// stop or give-way line before their junction (road-signs.js roadRules().lines), and the lines a car crosses without
// stopping (a red light's, a stop sign's).
import { segDist } from './geom.js';

// m/s for traffic going dir (1 along the way, -1 against it): maxspeed (km/h or mph, or :forward/:backward), or a
// zone's limit ('DE:zone30', zone:maxspeed 'DE:30'; mph in GB and the US), else null
export function tagSpeed(r, dir = 1) {
  const t = r.t, x = String(t[dir > 0 ? 'maxspeed:forward' : 'maxspeed:backward'] || t.maxspeed || t['zone:maxspeed'] || t['maxspeed:type'] || '').trim();
  const m = /^(\d+(?:\.\d+)?)\s*(mph)?$/.exec(x) || /^([a-z]{2}):(?:zone:?)?(\d+)$/i.exec(x), mph = m && (m[2] === 'mph' || /^(GB|US)$/i.test(m[1]));
  const v = m ? (/^[a-z]/i.test(m[1]) ? m[2] : m[1]) * (mph ? 0.447 : 1 / 3.6) : 0;
  return v >= 2 && v <= 40 ? v : null;
}

// Stop and give-way lines: the edge each lies on, coming into a junction without lights, gets its `sign` (its cars
// stop, or give way, before they take the junction). → the stop lines as ranRed() reads them, for ranStop().
export function signRules(edges, lines) {
  const stops = [];
  for (const l of lines) {
    const m = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2], u = [l.dx, l.dz]; let best = null, bd = 45;
    for (const e of edges) {
      if (e.r !== l.road || !e.to.junction || e.signal || !e.lanes.length) continue;
      const d = Math.hypot(e.to.p[0] - m[0], e.to.p[1] - m[1]); if (d >= bd || (e.to.p[0] - m[0]) * u[0] + (e.to.p[1] - m[1]) * u[1] < 0) continue;
      for (let i = 1; i < e.g.length; i++) { // (the line lies across the edge, the way it runs)
        const [ax, az] = e.g[i - 1], dx = e.g[i][0] - ax, dz = e.g[i][1] - az, len = Math.hypot(dx, dz);
        if (len && segDist(m[0], m[1], { ax, az, dx, dz, l2: len * len })[0] < e.r.hw + 1 && (dx * u[0] + dz * u[1]) / len > 0.5) { bd = d; best = e; break; }
      }
    }
    if (best) best.sign = l.kind;
    if (l.kind === 'stop') stops.push({ cx: m[0], cz: m[1], ux: u[0], uz: u[1], half: Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) / 2 + 0.5 });
  }
  return stops;
}
// The stop line (graph.stops) a move from (ax, az) to (bx, bz) crossed without the car stopping before it: halted is
// where it last stood still ([x, z], or null), which counts within HALT m of the line.
export const HALT = 12;
export function ranStop(stops, ax, az, bx, bz, halted) {
  const s = ranRed(stops, ax, az, bx, bz, () => true);
  return s && !(halted && Math.hypot(halted[0] - s.cx, halted[1] - s.cz) < HALT) ? s : null;
}

// The light whose stop line a move from (ax, az) to (bx, bz) crossed on its way into the junction while it showed red
// (signals: graph.signals, their state kept up to date by step()), or null.
export function ranRed(signals, ax, az, bx, bz, stop = state => state === 'red') { // (stop: which lights count)
  for (const s of signals) {
    if (!stop(s.state)) continue;
    const da = (ax - s.cx) * s.ux + (az - s.cz) * s.uz, db = (bx - s.cx) * s.ux + (bz - s.cz) * s.uz;
    if (da >= 0 || db < 0) continue; // it didn't go over the line, or went over it the other way
    const t = da / (da - db), lx = ax + (bx - ax) * t - s.cx, lz = az + (bz - az) * t - s.cz;
    if (Math.abs(lz * s.ux - lx * s.uz) <= s.half) return s;
  }
  return null;
}
