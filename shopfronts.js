// Attach a mapped ground-floor business only to a footprint that contains it.
import { bbox, inPoly } from './geom.js';

function atGroundFloor(t) {
  return t.level == null || String(t.level).split(';').some(v => v.trim() === '0');
}

export function isGroundBusiness(t) {
  return atGroundFloor(t) && ((t.shop && !['no', 'closed', 'vacant', 'disused'].includes(t.shop)) ||
    ['pharmacy', 'cafe', 'restaurant', 'bar'].includes(t.amenity));
}

export function shopKind(t) {
  if (!atGroundFloor(t)) return null;
  if (t.shop === 'bakery') return 'bakery';
  if (t.amenity === 'pharmacy' || t.shop === 'pharmacy') return 'pharmacy';
  if (t.amenity === 'cafe') return 'cafe';
  return null;
}

function touchesRing([x, z], ring) {
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = ring[i], [c, d] = ring[(i + 1) % ring.length];
    const dx = c - a, dz = d - b;
    const u = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - a - u * dx, z - b - u * dz) <= 0.1) return true;
  }
  return false;
}

export function matchShopfronts(owners, points) {
  const matches = new Map(), bins = new Map();
  const cell = x => Math.floor(x / 32);
  for (const item of points) {
    const key = cell(item.p[0]) + '/' + cell(item.p[1]);
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(item);
  }
  const tenants = new Map();
  for (const owner of owners) {
    const kind = shopKind(owner.t);
    if (kind) matches.set(owner, { kind, name: owner.t.name?.trim() || '' });
    const b = bbox(owner.outer);
    for (let i = cell(b.x0 - 0.1); i <= cell(b.x1 + 0.1); i++) for (let j = cell(b.z0 - 0.1); j <= cell(b.z1 + 0.1); j++) {
      for (const item of bins.get(i + '/' + j) || []) {
        const [x, z] = item.p;
        if (x < b.x0 - 0.1 || x > b.x1 + 0.1 || z < b.z0 - 0.1 || z > b.z1 + 0.1) continue;
        if (!inPoly(x,z,owner.outer) && !touchesRing(item.p,owner.outer)) continue;
        if (owner.holes.some(h => inPoly(x,z,h) || touchesRing(item.p,h))) continue;
        if (!tenants.has(item)) tenants.set(item, []);
        tenants.get(item).push(owner);
      }
    }
  }
  const claimed = new Set();
  for (const [item, buildings] of tenants) for (const owner of buildings) {
    const direct = matches.get(owner), kind = shopKind(item.t), name = item.t.name?.trim() || '';
    const otherBusiness = isGroundBusiness(owner.t) && owner.t.shop !== 'yes' && !shopKind(owner.t);
    if (buildings.length > 1 || claimed.has(owner) || otherBusiness || !kind ||
        (direct && (direct.kind !== kind || (direct.name && name && direct.name !== name)))) matches.delete(owner);
    else matches.set(owner, { kind, name: name || direct?.name || '', point: item.p });
    claimed.add(owner);
  }
  return matches;
}

export function shopDoor(faces, shop) {
  if (!shop) return null;
  const options = [];
  for (const face of faces) {
    const w = face.wall;
    if (!w.exterior || w.courtyard || w.length < 2.4 || w.height < 2.9 || !Number.isFinite(face.score)) continue;
    for (const u of face.doors) {
      const d = shop.point ? Math.hypot(w.a[0] + u*w.dx - shop.point[0], w.a[1] + u*w.dz - shop.point[1]) : 0;
      options.push({ face, u, d });
    }
  }
  options.sort((a,b) => a.d - b.d);
  if (!options.length || (options.length > 1 && options[1].d - options[0].d < 1)) return null;
  return options[0];
}
