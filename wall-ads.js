// What hangs on the buildings (pure, Node-tested): painted ads on the blank party walls a lower neighbour leaves bare
// (the gable ads of Paris), and flags over the street on town halls and embassies. ad-mesh.js draws both.
import { inPoly } from './geom.js';

const key = (a, b) => { const p = a[0].toFixed(2) + ',' + a[1].toFixed(2), q = b[0].toFixed(2) + ',' + b[1].toFixed(2); return p < q ? p + ' ' + q : q + ' ' + p; };
const outward = (ring, ax, az, bx, bz) => { // the unit normal of edge a→b pointing out of the ring
  const L = Math.hypot(bx - ax, bz - az), nx = (bz - az) / L, nz = -(bx - ax) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2;
  return inPoly(mx + nx * 0.3, mz + nz * 0.3, ring) ? [-nx, -nz] : [nx, nz];
};
export const EU = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));
export const flagCode = s => /^[a-z]{2}\b/i.test(s ?? '') ? s.slice(0, 2).toUpperCase() : null; // ('FR', 'de;eu' → 'DE')

// blds: buildings.js blds ({ ring, pw, h, e, … }); rnd: seeded random; share: how many bare gables get an ad.
// → [{ ax, az, bx, bz, nx, nz, y0, y1 }]: a painted rectangle from a to b along the wall (n: its outward normal), y0–y1 up.
export function gableAds(blds, rnd, share = 0.4) {
  const edges = new Map(), out = [];
  for (const b of blds) if (b.ring) b.ring.forEach((p, i) => { const k = key(p, b.ring[(i + 1) % b.ring.length]); edges.has(k) ? edges.get(k).push(b) : edges.set(k, [b]); });
  for (const b of blds) {
    if (!b.ring || !b.pw?.some(Boolean)) continue;
    for (let i = 0; i < b.ring.length; i++) {
      if (!b.pw[i]) continue;
      const a = b.ring[i], c = b.ring[(i + 1) % b.ring.length], next = edges.get(key(a, c)).filter(o => o !== b);
      if (!next.length) continue;
      const y0 = Math.max(...next.map(o => o.h)) + 0.8, y1 = b.e - 0.8, L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (y1 - y0 < 4 || L < 5.5 || rnd() >= share) continue;
      let w = Math.min(L - 1.2, 14, (y1 - y0) * 1.6); const h = Math.min(y1 - y0, 11, w * 1.6); w = Math.min(w, h * 1.6);
      const ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L, m = L / 2, [nx, nz] = outward(b.ring, ...a, ...c);
      out.push({ ax: a[0] + ux * (m - w / 2), az: a[1] + uz * (m - w / 2), bx: a[0] + ux * (m + w / 2), bz: a[1] + uz * (m + w / 2), nx, nz, y0: y1 - h, y1 });
    }
  }
  return out;
}

// civic: furniture nodes of kind 'civic' (a town hall or embassy mapped as a point: { t, point }); roadAt(x, z) → { drv, de }
// (world.js); country: the area's (road-layout.js countryCode). A town hall flies the country's flag (and the EU's in the
// EU), an embassy its own country's (its `country` tag), on short poles over its front: the outer wall nearest a street.
// → [{ x, z, y, nx, nz, flag }]: where a pole leaves the wall, n the way out.
export function civicFlags(blds, civic, roadAt, country) {
  const out = [], home = flagCode(country), used = new Set(); // (a point flies its flags once, not on every part round it)
  for (const b of blds) {
    if (!b.ring || !b.t) continue;
    const node = civic.find(n => !used.has(n) && inPoly(n.point[0], n.point[1], b.ring)), t = { ...node?.t, ...b.t };
    const flags = t.amenity === 'townhall' ? [home, EU.has(home) && 'EU'] : t.amenity === 'embassy' || t.office === 'diplomatic' ? [flagCode(t.country)] : [];
    const fly = flags.filter(Boolean); if (!fly.length) continue;
    let best = null;
    for (let i = 0; i < b.ring.length; i++) {
      const a = b.ring[i], c = b.ring[(i + 1) % b.ring.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (b.pw?.[i] || L < 3 * fly.length) continue;
      const [nx, nz] = outward(b.ring, ...a, ...c), mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, { drv, de } = roadAt(mx + nx, mz + nz);
      if (drv && de < 20 && (!best || de - L / 20 < best.d)) best = { d: de - L / 20, mx, mz, nx, nz, ux: (c[0] - a[0]) / L, uz: (c[1] - a[1]) / L }; // (the nearest street, a longer wall if about as near)
    }
    if (!best) continue;
    if (node) used.add(node);
    const y = b.g + Math.max(3.5, Math.min(b.e - b.g - 1.5, 7.5));
    fly.forEach((flag, j) => { const s = (j - (fly.length - 1) / 2) * 3; out.push({ x: best.mx + best.ux * s, z: best.mz + best.uz * s, y, nx: best.nx, nz: best.nz, flag }); });
  }
  return out;
}
