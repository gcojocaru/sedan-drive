import test from 'node:test';
import assert from 'node:assert/strict';
import { tileX, tileY, tileBounds, validTile, boxAround, tilesIn, boundsOf, extentOf, splitTiles, mergeTiles, clipTo } from '../area-tiles.js';

const inside = (b, lat, lon) => lat >= b.s && lat <= b.n && lon >= b.w && lon <= b.e;

test('a point lies in its square; squares are about 0.8 km across in Paris and 1.2 km at the equator', () => {
  for (const [lat, lon] of [[48.8738, 2.295], [44.427, 26.1025], [-33.86, 151.21], [0.0001, 0.0001], [64.1, -21.9]]) {
    const t = { x: tileX(lon), y: tileY(lat) }; assert.ok(validTile(t)); assert.ok(inside(tileBounds(t), lat, lon), lat + ',' + lon);
  }
  const width = (lat, lon) => { const b = tileBounds({ x: tileX(lon), y: tileY(lat) }); return (b.e - b.w) * 111320 * Math.cos((b.s + b.n) / 2 * Math.PI / 180); };
  assert.ok(Math.abs(width(48.87, 2.29) - 806) < 15, 'Paris ' + width(48.87, 2.29));
  assert.ok(Math.abs(width(0.5, 10) - 1223) < 5, 'equator ' + width(0.5, 10));
  assert.ok(!validTile({ x: -1, y: 0 }) && !validTile({ x: 1.5, y: 0 }) && !validTile({ x: 0, y: 2 ** 15 }));
});

test('the squares round a place cover its whole box, and no more than they need', () => {
  for (const [lat, lon] of [[48.8738, 2.295], [44.427, 26.1025], [-33.86, 151.21]]) {
    const box = boxAround(lat, lon, 560), tiles = tilesIn(box), all = boundsOf(tiles);
    assert.ok(all.s <= box.s && all.n >= box.n && all.w <= box.w && all.e >= box.e, 'covered');
    for (const [a, o] of [[box.s, box.w], [box.n, box.e], [box.s, box.e], [box.n, box.w], [lat, lon]]) assert.ok(tiles.some(t => inside(tileBounds(t), a, o)));
    assert.ok(tiles.length >= 4 && tiles.length <= 9, tiles.length + ' squares');
  }
});

test('a download splits into squares: a node into its own, a way into every square it crosses, the country into all', () => {
  const a = { x: tileX(2.29), y: tileY(48.87) }, b = { x: a.x + 1, y: a.y }, ba = tileBounds(a), bb = tileBounds(b), midLat = (ba.s + ba.n) / 2;
  const node = { type: 'node', id: 1, lat: midLat, lon: (ba.w + ba.e) / 2 };
  const road = { type: 'way', id: 2, geometry: [{ lat: midLat, lon: ba.e - 0.001 }, { lat: midLat, lon: bb.w + 0.001 }] };
  const yard = { type: 'relation', id: 3, members: [{ type: 'way', geometry: [{ lat: midLat, lon: bb.e - 0.002 }, { lat: midLat + 0.0005, lon: bb.e - 0.001 }] }] };
  const country = { type: 'area', id: 4, tags: { 'ISO3166-1': 'FR' } };
  const by = splitTiles([node, road, yard, country], [a, b]), ids = k => by.get(k).map(e => e.id);
  assert.deepEqual(ids(a.x + '/' + a.y), [1, 2, 4]);
  assert.deepEqual(ids(b.x + '/' + b.y), [2, 3, 4]);
  assert.deepEqual(extentOf({ bounds: { minlat: 1, minlon: 2, maxlat: 3, maxlon: 4 } }), { s: 1, w: 2, n: 3, e: 4 });
});

test('squares merge back with each element once, and cut down to a box', () => {
  const road = { type: 'way', id: 2, geometry: [{ lat: 1, lon: 1 }, { lat: 1, lon: 2 }] }, far = { type: 'node', id: 7, lat: 5, lon: 5 };
  const merged = mergeTiles([[road, { type: 'node', id: 2, lat: 1, lon: 1 }], [road, far, { type: 'area' }, { type: 'area' }]]);
  assert.equal(merged.length, 5, 'a node and a way may share an id; elements without one all stay');
  assert.deepEqual(clipTo(merged, { s: 0, w: 0, n: 1.5, e: 1.5 }).map(e => e.type + (e.id ?? '')), ['way2', 'node2', 'area', 'area']);
});

test('a region is the 2×2 squares round the nearest grid corner, centred on it, holding the place it was asked for', async () => {
  const { regionAround, toLocal, toLatLon } = await import('../area-tiles.js');
  for (const [lat, lon] of [[48.8738, 2.295], [44.427, 26.1025], [-33.86, 151.21], [0.3, 10]]) {
    const r = regionAround(lat, lon), p = toLocal(r, lat, lon), back = toLatLon(r, p.x, p.z);
    assert.equal(r.tiles.length, 4); assert.ok(Math.abs(p.x) <= r.half && Math.abs(p.z) <= r.half, 'the place is inside');
    assert.ok(Math.abs(back.lat - lat) < 1e-9 && Math.abs(back.lon - lon) < 1e-9);
    const again = regionAround(+r.lat.toFixed(4), +r.lon.toFixed(4)); assert.ok(again.lat === r.lat && again.lon === r.lon, 'its 4-decimal address names the same region');
    for (const t of r.tiles) { const b = tileBounds(t); assert.ok(b.s <= r.lat + 1e-9 || b.n >= r.lat - 1e-9); }
  }
  const paris = regionAround(48.8738, 2.295); assert.ok(paris.half > 790 && paris.half < 810, 'Paris ' + paris.half);
});
