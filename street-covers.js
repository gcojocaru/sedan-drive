// What's set into the street (pure, tested): manhole covers in the lanes and drain grates in the gutter along each
// kerb, laid out along the stretches outside junctions (road-layout.js markSections) so none sits in a junction's box.
// cover-mesh.js draws them.
import { cumLen, pointAt } from './geom.js';

// roads: prepared roads (road-layout.js: markSections, lanes); rand: seeded 0–1.
// → { manholes, drains }: [x, z, a] each, a the angle (radians, three.js y rotation) that turns +x along the street.
export function planCovers(roads, rand) {
  const manholes = [], drains = [];
  for (const r of roads) {
    const t = r.t || {};
    if ((t.bridge && t.bridge !== 'no') || (t.tunnel && t.tunnel !== 'no') || r.hw < 2.2 || !r.markSections) continue;
    const shift = r.lanes?.shift ?? 0, edge = Math.min(r.lanes?.edge ?? r.hw, r.hw);
    for (const line of r.markSections) {
      const cum = cumLen(line), L = cum.at(-1);
      if (L < 6) continue;
      const along = (s, off, out) => { const [x, z, ux, uz] = pointAt(line, cum, s); out.push([x - uz * off, z + ux * off, Math.atan2(-uz, ux)]); };
      // a manhole every 35–65 m, somewhere across the lanes
      for (let s = 8 + rand() * 30; s < L - 4; s += 35 + rand() * 30) along(s, shift + (rand() * 2 - 1) * edge * 0.6, manholes);
      // a drain every 22–34 m in the gutter on each side of a street with kerbs
      if (r.walk) for (const side of [-1, 1]) for (let s = 3 + rand() * 12; s < L - 3; s += 22 + rand() * 12) along(s, side * (r.hw - 0.3), drains);
    }
  }
  return { manholes, drains };
}
