// Church towers and spires (pure, tested). Which mapped buildings and parts are bell towers; the roof a church or bell
// tower takes when the map gives none (a spire, a campanile's low pyramid or an onion dome, by the country); and a tower
// for a church mapped as one outline with no tower: square, inside the outline at the end of its long axis nearer the
// west, rising well over the nave. buildingFootprints (buildings.js) adds those towers as parts of their church.
import { obb, inPoly, bbox, seeded } from './geom.js';

const CHURCH_T = new Set(['church', 'cathedral', 'chapel', 'basilica']);
const BELL_T = new Set(['bell_tower', 'campanile', 'belfry']);
const ONION = new Set('RU UA BY MD BG RS MK GE AT CZ SK'.split(' ')); // onion domes
const LOW = new Set('IT ES PT GR MT CY HR AL SM VA AD'.split(' ')); // campanili under a low pyramid
const SPIRE = 6, PITCH = 1; // a roof's height per metre of the tower's half width: a spire three times as tall as it is wide
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };

export const isChurch = t => CHURCH_T.has(t.building) || (!!t.building && t.amenity === 'place_of_worship' && t.religion === 'christian');
// a bell tower: tagged as one, or a part called a tower standing in a church's outline (parent: the outline's tags)
export const isBellTower = (t, parent) => BELL_T.has(t.building) || BELL_T.has(t['building:part']) || t['tower:type'] === 'bell_tower' ||
  (t['building:part'] === 'tower' && !!parent && isChurch(parent));

// The roof the map leaves out: null, or { shape?, k?, material?, tower? } (shape: buildings.js's ROOF_SHAPE value; k: the
// roof's height per metre of half width, and its height may then reach past the usual cap; tower: draw it as a monument).
// A tagged roof shape stays, but a tower's pyramid still rises as a spire. capped: another part stands on this one.
export function roofFor(t, parent, country, capped = false, id = 0) {
  const tower = isBellTower(t, parent), shape = t['roof:shape'];
  if (!tower) return isChurch(t) && !shape ? { shape: 'gabled' } : null;
  const low = LOW.has(country), k = low ? PITCH : SPIRE, r = seeded(id * 31 + 7)();
  const material = low ? undefined : r < 0.6 ? 'slate' : r < 0.85 ? 'copper' : 'zinc';
  if (shape) return shape === 'pyramidal' || shape === 'cone' ? { tower, k, material } : { tower };
  if (capped || t['roof:levels'] === '0') return { tower };
  return ONION.has(country) ? { tower, shape: 'onion' } : { tower, shape: 'pyramidal', k, material };
}

// A tower for a church mapped as a single outline (outer: its ring, t: its tags): null when it is too small or not long
// enough to have an end, or no tower square fits inside it; else { ring, top, nave }: the tower's square, its height to
// the tip, and the nave's height when the church's own height tag is the spire's (else null, the nave as it was).
export function churchTower(outer, t) {
  const o = obb(outer); if (!o || o.hl < 7 || o.hw < 3 || o.hl < 1.3 * o.hw) return null;
  const s = Math.min(10, 2 * o.hw - 0.8, Math.max(4.5, 1.1 * o.hw)), h = s / 2, vx = -o.uz, vz = o.ux;
  const H = num(t.height), lv = num(t['building:levels']), tall = H > 28;
  const naveH = tall ? Math.min(25, Math.max(10, H * 0.4)) : H || (lv ? lv * 4 : t.building === 'cathedral' ? 30 : 15);
  const top = tall ? H : Math.min(90, Math.max(30, naveH * 1.8 + o.hl * 0.8));
  // the west end first (x is east), then the east; a detailed outline's buttresses and side chapels may need the square
  // further in, smaller, or off the box's middle line
  for (const d of o.ux <= 0 ? [1, -1] : [-1, 1]) for (const k of [1, 0.75]) for (const off of [0, -0.25, 0.25]) for (let i = 0.3; i < o.hl * 0.4; i += 1.5) {
    const q = h * k, a = d * (o.hl - q - i), b = off * o.hw, cx = o.cx + a * o.ux + b * vx, cz = o.cz + a * o.uz + b * vz;
    const ring = [[-q, -q], [q, -q], [q, q], [-q, q]].map(([u, v]) => [cx + u * o.ux + v * vx, cz + u * o.uz + v * vz]);
    if (ring.every(p => inPoly(p[0], p[1], outer))) return { ring, top, nave: tall ? naveH : null };
  }
  return null;
}

// What buildingFootprints needs: roofs (poly → roofFor's answer, for every church and bell tower), towers (the parts to
// add, { kind: 'part', id, outer, holes, t, church }) and nave (church poly → its nave's height, where the tower took the
// height tag). bPolys: the building outlines and parts; hidden: outlines whose parts are drawn instead; parentOutline:
// part → its outline; inner(ring): a point inside a ring.
export function churchTowers(bPolys, hidden, parentOutline, country, inner) {
  const roofs = new Map(), towers = [], nave = new Map(), parts = bPolys.filter(b => b.kind === 'part').map(p => ({ p, at: inner(p.outer), base: num(p.t.min_height) }));
  const bells = bPolys.filter(b => isBellTower(b.t, parentOutline.get(b)?.t)).map(b => inner(b.outer));
  for (const b of bPolys) {
    const parent = parentOutline.get(b)?.t, tower = isBellTower(b.t, parent);
    if (!tower && !isChurch(b.t)) continue;
    const capped = tower && b.kind === 'part' && parts.some(q => q.p !== b && q.base > 0 && inPoly(q.at[0], q.at[1], b.outer));
    const roof = roofFor(b.t, parent, country, capped, b.id || 0); if (roof) roofs.set(b, roof);
    if (tower || hidden.has(b) || b.kind !== 'building') continue;
    const B = bbox(b.outer); if (bells.some(([x, z]) => x > B.x0 - 15 && x < B.x1 + 15 && z > B.z0 - 15 && z < B.z1 + 15)) continue; // its tower is mapped
    const tw = churchTower(b.outer, b.t); if (!tw) continue;
    const t = { 'building:part': 'tower', height: String(tw.top) };
    for (const k of ['building:colour', 'building:material', 'start_date']) if (b.t[k]) t[k] = b.t[k];
    const part = { kind: 'part', id: (b.id || 0) * 2 + 1, outer: [...tw.ring, tw.ring[0]], holes: [], t };
    towers.push(part); parentOutline.set(part, b); roofs.set(part, roofFor(t, b.t, country, false, part.id));
    if (tw.nave) nave.set(b, tw.nave);
  }
  return { roofs, towers, nave };
}
