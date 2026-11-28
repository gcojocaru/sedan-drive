// The flight that opens a drive on the real map: from high beyond the area's landmark, over the streets and down to
// the car, ending where the orbit round the car begins (orbitPose in drive-core.js), so one runs on into the other.
// Pure, tested in Node.

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// The landmark to fly past: the most striking building within `reach` m of (x, z), by its height above the ground,
// three times for a monument, less the further away it is; none under 18 m. blds: buildings.js blds ({ h: the top,
// mon, x0, x1, z0, z1 }); ground(x, z). Returns { x, z, top, size } or null.
export function pickLandmark(blds, x, z, ground, reach = 450) {
  let best = null, score = 0;
  for (const b of blds) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, d = Math.hypot(cx - x, cz - z); if (d > reach) continue;
    const tall = b.h - ground(cx, cz); if (tall < 18) continue;
    const s = tall * (b.mon ? 3 : 1) / (1 + d / 250);
    if (s > score) { score = s; best = { x: cx, z: cz, top: b.h, size: Math.hypot(b.x1 - b.x0, b.z1 - b.z0) }; }
  }
  return best;
}

// car: { x, z, h, y } (y: the ground under it); end: { pos, look } where the flight lands (orbitPose(st, 0));
// landmark: from pickLandmark, or null (then it starts behind the car); solid(x, z, y): whether a point is inside a
// building. The camera starts beyond the landmark and above it, looking at it, crosses over it, turns to look at the
// car and comes to a hover 30 m straight above the end (over the road behind the car); then it drops onto the end.
// The crossing keeps 6 m clear of the rooftops: while any point of it isn't, it flies 30 m higher. Returns
// { seconds, at(u) → { pos, look } } for u from 0 to 1 (each part eased in and out).
export function flyover(car, end, landmark, solid = () => false) {
  const L = landmark ?? { x: car.x - Math.cos(car.h) * 120, z: car.z + Math.sin(car.h) * 120, top: car.y + 30, size: 0 };
  let dx = L.x - car.x, dz = L.z - car.z, d = Math.hypot(dx, dz);
  if (d < 1) { dx = -Math.cos(car.h); dz = Math.sin(car.h); d = 1; } // (standing at the landmark: start behind the car)
  dx /= d; dz /= d;
  const away = Math.max(110, 1.5 * L.size), seconds = Math.max(5, Math.min(8, 4 + (d + away) / 120)), CROSS = 0.72;
  const look0 = [L.x, car.y + 0.6 * (L.top - car.y), L.z], E = end.pos, P = [E[0], E[1] + 30, E[2]];
  const crossing = H => {
    const S = [L.x + dx * away, H + 15, L.z + dz * away], C1 = [L.x, H, L.z], C2 = [P[0], Math.max(H, P[1]), P[2]];
    return u => { const v = 1 - u; return S.map((s, i) => v * v * v * s + 3 * v * v * u * C1[i] + 3 * v * u * u * C2[i] + u * u * u * P[i]); };
  };
  let H = Math.max(L.top, car.y) + 60, curve = crossing(H); // (high enough over the landmark to keep the streets round it in view)
  for (let tries = 0; tries < 8; tries++) {
    let clear = true; for (let i = 0; i <= 80 && clear; i++) { const p = curve(i / 80); if (solid(p[0], p[2], p[1] - 6)) clear = false; }
    if (clear) break; H += 30; curve = crossing(H);
  }
  return { seconds, at: u => {
    if (u < CROSS) { const e = ss(0, CROSS, u); return { pos: curve(e), look: mix(look0, end.look, ss(0.45, 0.95, e)) }; }
    return { pos: mix(P, E, ss(CROSS, 1, u)), look: end.look };
  } };
}
