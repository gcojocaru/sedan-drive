// Street lamps where the map has them (highway=street_lamp). Paris maps most of its lamps, many with nothing but their
// place; where the tags say more, a lamp is on a wall bracket (support=wall_mounted, lamp_mount=wall…) rather than a
// post, its height sets its size, and its light is cool white (LED, metal halide) or sodium orange rather than the warm
// default. Lamps hung on wires over the street are left out (there's no post to draw). Each lamp's arm reaches over the
// nearest street. world.js streetLamps draws them, and spaces its own lamps along the streets only where none is
// mapped nearby. Pure, tested.
import { gkey, segDist } from './geom.js';

export const LAMP_H = 7.3;   // m: the drawn lamp's head height at size 1 (world.js streetLamps)
export const NEAR = 20;      // m: a mapped lamp this near keeps the streets' spaced lamps away
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : NaN; };

// t: a lamp's tags. → { wall, size, tint: 'warm' | 'white' | 'orange' }, or null for a lamp hung over the street
export function lampKind(t = {}) {
  const mount = String(t.lamp_mount || ''), support = String(t.support || '');
  if (/suspen|wire|cable/.test(mount) || /suspended|wire|cable|ceiling/.test(support)) return null;
  const wall = /^wall/.test(support) || /^wall/.test(mount);
  const h = num(t.height), size = h >= 2.5 && h <= 15 ? h / LAMP_H : wall ? 0.7 : 1;
  const kind = [t['light:colour'], t.lamp_type, t['light:method']].join(' ').toLowerCase();
  const tint = /orange|yellow|sodium/.test(kind) ? 'orange' : /white|led|halide|fluorescent|mercury/.test(kind) ? 'white' : 'warm';
  return { wall, size, tint };
}

// pts: [{ p: [x, z], t }] mapped lamps; roads: world.js drivable roads ({ g, hw, t }); ok(x, z, wall): whether a lamp
// may stand there. → lamps as world.js draws them: [x, z, ax, az, level (Infinity: a bridge's deck), wall, size, tint],
// the arm (ax, az) pointing at the nearest street within 25 m (else along +x)
export function mappedLamps(pts, roads, ok = () => true) {
  const grid = new Map(), C = 25;
  for (const r of roads) for (let i = 1; i < r.g.length; i++) {
    const [ax, az] = r.g[i - 1], dx = r.g[i][0] - ax, dz = r.g[i][1] - az, s = { ax, az, dx, dz, l2: dx * dx + dz * dz || 1e-9, r };
    for (let x = Math.floor(Math.min(ax, ax + dx) / C); x <= Math.floor(Math.max(ax, ax + dx) / C); x++)
      for (let z = Math.floor(Math.min(az, az + dz) / C); z <= Math.floor(Math.max(az, az + dz) / C); z++) { const k = gkey(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); }
  }
  const out = [];
  for (const { p: [x, z], t } of pts) {
    const kind = lampKind(t);
    if (!kind || !ok(x, z, kind.wall)) continue;
    let best = null, bd = 25;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of grid.get(gkey(Math.floor(x / C) + i, Math.floor(z / C) + j)) || []) {
      const [d, u] = segDist(x, z, s); if (d < bd) { bd = d; best = [s.ax + s.dx * u, s.az + s.dz * u, s.r]; }
    }
    const ax = best ? best[0] - x : 1, az = best ? best[1] - z : 0, l = Math.hypot(ax, az) || 1;
    const deck = best && best[2].t?.bridge && best[2].t.bridge !== 'no' && bd < best[2].hw + 3;
    out.push([x, z, ax / l, az / l, deck ? Infinity : undefined, kind.wall, kind.size, kind.tint]);
  }
  return out;
}

// lamps: mappedLamps' result. → (x, z) => whether a mapped lamp stands within NEAR m
export function nearLamp(lamps) {
  const grid = new Map();
  for (const l of lamps) { const k = gkey(Math.floor(l[0] / NEAR), Math.floor(l[1] / NEAR)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(l); }
  return (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const l of grid.get(gkey(Math.floor(x / NEAR) + i, Math.floor(z / NEAR) + j)) || []) if ((l[0] - x) ** 2 + (l[1] - z) ** 2 < NEAR * NEAR) return true; return false; };
}
