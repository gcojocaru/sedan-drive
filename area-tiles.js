// The map as a fixed grid of squares: the web-map tiles of zoom 15 (about 1.2 km across at the equator, 0.8 km in
// Paris). Every player and every visit shares the same squares, so each is downloaded, cached and later owned whole.
// Pure, imported by the browser (map-data.js) and the proxy (proxy/worker.js).
// A square is { x, y }; its data is the Overpass elements that touch it (a way crossing two squares is in both).
export const Z = 15, N = 2 ** Z;
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;

export const tileX = lon => Math.min(N - 1, Math.max(0, Math.floor((lon + 180) / 360 * N)));
const rowOf = lat => { const s = Math.sin(rad(Math.max(-85.05, Math.min(85.05, lat)))); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N; }; // (fractional)
export const tileY = lat => Math.min(N - 1, Math.max(0, Math.floor(rowOf(lat))));
const latOf = y => deg(Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))));
// { s, w, n, e } in degrees
export const tileBounds = ({ x, y }) => ({ s: latOf(y + 1), w: x / N * 360 - 180, n: latOf(y), e: (x + 1) / N * 360 - 180 });
export const validTile = ({ x, y }) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < N && y < N;

// the box `m` metres each way round a point, { s, w, n, e }
export function boxAround(lat, lon, m) {
  const dLat = m / 110574, dLon = m / (111320 * Math.cos(rad(lat)));
  return { s: lat - dLat, w: lon - dLon, n: lat + dLat, e: lon + dLon };
}
// every square the box touches, row by row from the north-west
export function tilesIn({ s, w, n, e }) {
  const out = [];
  for (let y = tileY(n); y <= tileY(s); y++) for (let x = tileX(w); x <= tileX(e); x++) out.push({ x, y });
  return out;
}
// the box round a set of squares
export function boundsOf(tiles) {
  const b = tiles.map(tileBounds);
  return { s: Math.min(...b.map(t => t.s)), w: Math.min(...b.map(t => t.w)), n: Math.max(...b.map(t => t.n)), e: Math.max(...b.map(t => t.e)) };
}

// An element's extent { s, w, n, e }, or null for what has no place (the country an `is_in` query names: every square
// keeps it). Ways and relations from `out geom` carry their geometry; their `bounds`, when given, are used instead.
export function extentOf(el) {
  if (el.bounds) return { s: el.bounds.minlat, w: el.bounds.minlon, n: el.bounds.maxlat, e: el.bounds.maxlon };
  if (Number.isFinite(el.lat)) return { s: el.lat, w: el.lon, n: el.lat, e: el.lon };
  const pts = el.geometry || (el.members || []).flatMap(m => m.geometry || (Number.isFinite(m.lat) ? [m] : []));
  if (!pts.length) return null;
  let s = Infinity, w = Infinity, n = -Infinity, e = -Infinity;
  for (const p of pts) { if (!p) continue; s = Math.min(s, p.lat); n = Math.max(n, p.lat); w = Math.min(w, p.lon); e = Math.max(e, p.lon); }
  return s <= n ? { s, w, n, e } : null;
}
const touches = (a, b) => a.s <= b.n && a.n >= b.s && a.w <= b.e && a.e >= b.w;

// One download (of the box round some squares) → each square's elements: a Map from `${x}/${y}` to elements
export function splitTiles(elements, tiles) {
  const boxes = tiles.map(t => [t.x + '/' + t.y, tileBounds(t)]), out = new Map(boxes.map(([k]) => [k, []]));
  for (const el of elements) { const ext = extentOf(el); for (const [k, b] of boxes) if (!ext || touches(ext, b)) out.get(k).push(el); }
  return out;
}
// Several squares' elements → one list, each element once (by type and id; elements without an id are all kept)
export function mergeTiles(lists) {
  const seen = new Set(), out = [];
  for (const list of lists) for (const el of list) {
    if (el.id !== undefined) { const k = el.type + '/' + el.id; if (seen.has(k)) continue; seen.add(k); }
    out.push(el);
  }
  return out;
}
// what of a merged set touches the box (and the country, which has no place)
export const clipTo = (elements, box) => elements.filter(el => { const ext = extentOf(el); return !ext || touches(ext, box); });

// The region a drive happens in: the 2×2 squares round the grid corner nearest a point. That corner is the world's
// origin (world.js measures metres east (x) and south (z) from it), and the region reaches `half` metres each way:
// the squares' size, the least of its four sides (Mercator squares grow a little towards the poles), so the edge stays
// on the data. → { lat, lon, half, tiles }
export function regionAround(lat, lon) {
  const X = Math.min(N - 1, Math.max(1, Math.round((lon + 180) / 360 * N))), Y = Math.min(N - 1, Math.max(1, Math.round(rowOf(lat))));
  const tiles = [{ x: X - 1, y: Y - 1 }, { x: X, y: Y - 1 }, { x: X - 1, y: Y }, { x: X, y: Y }], b = boundsOf(tiles);
  const r = { lat: latOf(Y), lon: X / N * 360 - 180, tiles }, kx = 111320 * Math.cos(rad(r.lat));
  r.half = Math.min((r.lon - b.w) * kx, (b.e - r.lon) * kx, (b.n - r.lat) * 110574, (r.lat - b.s) * 110574);
  return r;
}
// a point's place in a region's world (metres, as world.js projects), and back
export const toLocal = (r, lat, lon) => ({ x: (lon - r.lon) * 111320 * Math.cos(rad(r.lat)), z: -(lat - r.lat) * 110574 });
export const toLatLon = (r, x, z) => ({ lat: r.lat - z / 110574, lon: r.lon + x / (111320 * Math.cos(rad(r.lat))) });
