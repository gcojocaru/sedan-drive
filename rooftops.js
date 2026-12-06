// What stands on the roofs, so the roofscape isn't bare (pure, Node-tested): chimney stacks with their pots on pitched
// roofs and along the party walls of mansard and terraced blocks (the Paris roofline), and on flat roofs air-conditioning
// units, vents, lift and stair housings and the odd aerial. buildings.js draws each as a box in the parapet buffer.
import { inPoly, signedArea } from './geom.js';

const toSeg = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

// b: one building's roof.
//   shape: 'flat', 'mansard' or 'pitched'; outer, holes: open rings of [x, z]; party: per edge of outer, whether a
//   neighbour shares it; base(x, z): the height the roof surface stands at there; top: the roof's highest point;
//   area (m²); tall: the eave's height above the ground; plant: 0–1, how much machinery a flat roof carries (offices and
//   panel blocks most, homes least); stacks: chimney stacks along the party walls of a flat-roofed terrace; rnd: seeded.
// → [{ kind, x, z, y, w, d, h, a }]: a box of w along the angle a (radians from +x towards +z), d across, from y up h.
// kind: 'stack' (masonry, the wall's colour), 'pot' (terracotta), 'ac', 'vent', 'housing' (the wall's colour), 'mast'.
export function roofClutter({ shape, outer, holes = [], party = [], base, top, area, tall = 10, plant = 0.5, stacks = false, rnd }) {
  const out = [], n = outer.length, rings = [outer, ...holes];
  const edgeGap = (x, z) => { let m = Infinity; for (const r of rings) for (let i = 0; i < r.length; i++) m = Math.min(m, toSeg(x, z, ...r[i], ...r[(i + 1) % r.length])); return m; };
  const inside = (x, z, margin) => inPoly(x, z, outer) && !holes.some(h => inPoly(x, z, h)) && edgeGap(x, z) >= margin;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const spot = (margin, clear = 0) => { // a random point on the roof, margin from its edges and clear of what's there already
    for (let k = 0; k < 14; k++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (inside(x, z, margin) && out.every(o => Math.hypot(o.x - x, o.z - z) > clear + Math.max(o.w, o.d) / 2)) return [x, z];
    }
    return null;
  };
  const box = (kind, x, z, y, w, d, h, a = 0) => out.push({ kind, x, z, y, w, d, h, a });
  const pots = (x, z, y, len, a, most) => { // terracotta pots in a row along the stack's top
    const k = Math.max(1, Math.min(most, Math.round(len / 1.1))), c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < k; i++) { const u = (i + 0.5) / k * len - len / 2; box('pot', x + c * u, z + s * u, y, 0.24, 0.24, 0.35 + rnd() * 0.2, a); }
  };
  const stack = (x, z, len, wide, a, above) => { // a chimney stack from below the roof surface to above the ridge, pots on it
    const y = base(x, z) - 0.3, h = Math.max(0.6, top + above - y);
    box('stack', x, z, y, len, wide, h, a); pots(x, z, y + h, len * 0.8, a, 4);
  };
  if (shape === 'mansard' || stacks) { // a stack on each party wall, where the flues of a terrace rise, straddling it
    const ccw = signedArea(outer) > 0;
    for (let i = 0; i < n; i++) {
      if (!party[i]) continue;
      const [ax, az] = outer[i], [bx, bz] = outer[(i + 1) % n], L = Math.hypot(bx - ax, bz - az); if (L < 3) continue;
      const [px, pz, qx, qz] = ccw ? [ax, az, bx, bz] : [bx, bz, ax, az]; if (px > qx || (px === qx && pz > qz)) continue; // the neighbour sees this wall run the other way: one of the two builds it
      const ux = (bx - ax) / L, uz = (bz - az) / L, f = 0.5 + (rnd() - 0.5) * 0.3;
      stack(ax + (bx - ax) * f, az + (bz - az) * f, Math.min(L * 0.6, 1.8 + rnd() * 2.4), 0.7 + rnd() * 0.2, Math.atan2(uz, ux), 1.4 + rnd() * 0.9);
    }
    if (shape === 'mansard' && !party.some(Boolean)) for (let k = area > 250 ? 2 : 1; k > 0; k--) { const p = spot(2.5, 3); if (p) stack(p[0], p[1], 1.2 + rnd(), 0.7, rnd() * Math.PI, 1.3 + rnd() * 0.7); }
  }
  if (shape === 'pitched') { // a house: a chimney or two through the roof, sometimes a TV aerial
    for (let k = area < 60 ? (rnd() < 0.6 ? 1 : 0) : 1 + (rnd() < 0.3); k > 0; k--) { const p = spot(1, 2); if (p) stack(p[0], p[1], 0.5 + rnd() * 0.3, 0.5, rnd() * Math.PI, 0.5 + rnd() * 0.4); }
    if (rnd() < 0.3) { const p = spot(1.5, 1); if (p) box('mast', p[0], p[1], base(...p) - 0.2, 0.07, 0.07, top - base(...p) + 2.2); }
  }
  if (shape === 'flat' && area >= 30) { // machinery: housings over the lifts and stairs, AC units, vents
    if (tall >= 12 && area > 250) for (let k = Math.min(3, 1 + Math.floor(area / 1500)); k > 0; k--) {
      const p = spot(3, 3); if (p) box('housing', p[0], p[1], base(...p), 3 + rnd() * 2, 3 + rnd() * 1.5, 2.4 + rnd() * 0.6, rnd() * Math.PI);
    }
    for (let k = Math.min(14, Math.floor(area / 160 * plant * (0.5 + rnd()))); k > 0; k--) { const p = spot(1, 0.6); if (p) box('ac', p[0], p[1], base(...p), 1.1, 0.8, 0.9, rnd() * Math.PI); }
    for (let k = Math.min(6, 1 + Math.floor(area / 400)); k > 0; k--) { const p = spot(0.8, 0.3); if (p) box('vent', p[0], p[1], base(...p), 0.45, 0.45, 0.5 + rnd() * 0.5); }
    if (plant < 0.5 && rnd() < 0.25) { const p = spot(1, 1); if (p) box('mast', p[0], p[1], base(...p), 0.07, 0.07, 2.5 + rnd() * 1.5); }
  }
  return out;
}
