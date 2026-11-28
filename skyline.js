// The far skyline: which of the buildings beyond the playable square to draw (they come from fetchSkyline in
// vector-fallback.js; skyline-mesh.js draws them). Pure, so it is tested in Node.
import { signedArea } from './geom.js';

// An outline with a point at most every `step` m (points closer to the last one kept are dropped), as an open ring.
export function thinRing(ring, step) {
  const out = [ring[0]];
  for (let i = 1; i < ring.length; i++) { const a = out.at(-1), p = ring[i]; if (Math.hypot(p[0] - a[0], p[1] - a[1]) >= step) out.push(p); }
  while (out.length > 3 && Math.hypot(out[0][0] - out.at(-1)[0], out[0][1] - out.at(-1)[1]) < step) out.pop();
  return out;
}

// blds: [{ ring, h, min }]. Outlines are thinned, and slivers and those whose middle is `taken(x, z)` (the map's own
// buildings stand there) left out; then the most prominent go first (height over distance from the middle, so tall and
// near; nearer than `near` m counts as `near`) until `budget` outline points are used. Returns [{ ring, h, min, d }],
// d: the distance from the middle (m).
export function planSkyline(blds, { budget, step = 3, near = 300, taken = () => false }) {
  const all = [];
  for (const b of blds) {
    if (!(b.h > b.min)) continue;
    const ring = thinRing(b.ring, step); if (ring.length < 3 || Math.abs(signedArea(ring)) < 4) continue;
    const x = ring.reduce((s, p) => s + p[0], 0) / ring.length, z = ring.reduce((s, p) => s + p[1], 0) / ring.length, d = Math.hypot(x, z);
    if (taken(x, z)) continue;
    all.push({ ring, h: b.h, min: b.min, d, s: b.h / Math.max(d, near) });
  }
  all.sort((a, b) => b.s - a.s);
  const out = []; let used = 0;
  for (const { s, ...b } of all) { if ((used += b.ring.length) > budget) break; out.push(b); }
  return out;
}
