// What furnishes the mapped areas (street-furniture.js planFurniture calls it with the area polygons): the line markings
// of sports pitches with their goals, hoops or net, swings, slides and climbing frames on playgrounds, rows of stalls on
// marketplaces and of headstones in cemeteries. Pure: placement only, furniture-mesh.js draws them.
import { inPoly, obb, polyArea, seeded, segDist } from './geom.js';

// a pitch's sport as it's drawn: its markings and what stands on it
export function sportOf(t) {
  const s = String(t.sport || '').split(';')[0].trim();
  return s === 'soccer' || s === 'football' ? 'soccer' : s === 'basketball' || s === 'tennis' ? s : 'other';
}
const STONES = 4000; // headstones in all, at most

// polys: world.js area polygons ({ kind, outer, holes, t }); clear(x, z): open ground there; add(object) → whether it fit
// (the furniture collision grid). → pitches: [{ x, z, h, l, w, sport }], the markings (half length and width, m).
export function areaProps(polys, clear, add) {
  const pitches = [];
  let stones = 0;
  for (const a of polys) {
    const t = a.t || {}, b = (t.leisure === 'pitch' || t.leisure === 'playground' || t.amenity === 'marketplace' || t.landuse === 'cemetery') && obb(a.outer);
    if (!b) continue;
    const h = Math.atan2(-b.uz, b.ux), random = seeded(Math.round(b.cx * 7 + b.cz * 13));
    const at = (u, v) => [b.cx + b.ux * u - b.uz * v, b.cz + b.uz * u + b.ux * v]; // u along the long side, v across
    const inside = (x, z, m) => inPoly(x, z, a.outer) && !a.holes.some(r => inPoly(x, z, r)) && edge(a.outer, x, z) >= m;
    const put = (kind, u, v, dh = 0, extra) => { const [x, z] = at(u, v); return add({ kind, x, z, h: h + dh, ...extra }); };
    if (t.leisure === 'pitch') {
      if (b.hw < 5) continue;
      const sport = sportOf(t), l = b.hl - 0.5, w = b.hw - 0.5;
      pitches.push({ x: b.cx, z: b.cz, h, l, w, sport });
      if (sport === 'soccer' && l > 12) for (const s of [-1, 1]) put(l > 40 && w > 20 ? 'goal' : 'goal_small', s * (l - 0.6), 0, s > 0 ? Math.PI / 2 : -Math.PI / 2); // (the mouth facing in)
      if (sport === 'basketball' && l > 8) for (const s of [-1, 1]) put('hoop', s * (l - 0.3), 0, s > 0 ? Math.PI : 0);
      if (sport === 'tennis') put('net', 0, 0, Math.PI / 2);
    } else if (t.leisure === 'playground') {
      const n = Math.min(6, Math.floor(polyArea(a.outer) / 60));
      for (let i = 0, tries = 0; i < n && tries < 40; tries++) {
        const [x, z] = at((random() * 2 - 1) * b.hl, (random() * 2 - 1) * b.hw);
        if (inside(x, z, 2) && clear(x, z) && add({ kind: ['swing', 'slide', 'climber'][i % 3], x, z, h: h + Math.floor(random() * 4) * Math.PI / 2 })) i++;
      }
    } else if (t.amenity === 'marketplace') { // rows of stalls along the long side, back to back in pairs, an aisle between pairs
      let n = 0;
      for (let v = -b.hw + 2; v <= b.hw - 2 && n < 60; v += 3.6) for (let u = -b.hl + 2; u <= b.hl - 2 && n < 60; u += 3.4) {
        const [x, z] = at(u, v), row = Math.round((v + b.hw - 2) / 3.6);
        if (random() < 0.75 && inside(x, z, 1.5) && clear(x, z) && put('stall', u, v, row % 2 ? Math.PI : 0, { colour: Math.floor(random() * 4) })) n++;
      }
    } else { // a cemetery: headstones in rows, a cross now and then
      for (let v = -b.hw + 1.5; v <= b.hw - 1.5 && stones < STONES; v += 2.6) for (let u = -b.hl + 1.5; u <= b.hl - 1.5 && stones < STONES; u += 1.4) {
        const [x, z] = at(u + (random() - 0.5) * 0.3, v);
        if (random() < 0.85 && inside(x, z, 1.5) && clear(x, z) && add({ kind: random() < 0.08 ? 'cross' : 'headstone', x, z, h: h + (random() - 0.5) * 0.1 })) stones++;
      }
    }
  }
  return pitches;
}
function edge(ring, x, z) { // how far (x, z) is from the ring's edges
  let d = Infinity;
  for (let i = 1; i < ring.length; i++) { const [ax, az] = ring[i - 1], dx = ring[i][0] - ax, dz = ring[i][1] - az; d = Math.min(d, segDist(x, z, { ax, az, dx, dz, l2: dx * dx + dz * dz || 1e-9 })[0]); }
  return d;
}
