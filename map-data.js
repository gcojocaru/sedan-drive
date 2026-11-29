// Where a place's map data comes from: the grid squares round it (area-tiles.js), each from the browser's IndexedDB
// cache, else the caching proxy (a square at a time), else the public Overpass servers (the squares missing, in one
// query, split afterwards); raced by area-fetch.js, with OpenFreeMap's vector tiles meanwhile when they are slow.
// Every source returns the same Overpass-shaped elements.
import { CACHE_V, AREA_PROXY, tileKey, overpassBoxQuery } from './osm-query.js';
import { boundsOf, splitTiles, mergeTiles } from './area-tiles.js';
import { fetchArea } from './area-fetch.js';

function idb() { return new Promise((res, rej) => { const r = indexedDB.open('sedan-map-cache', 1); r.onupgradeneeded = () => r.result.createObjectStore('osm'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function idbGet(k) { try { const db = await idb(); return await new Promise(res => { const q = db.transaction('osm').objectStore('osm').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch { return null; } }
async function idbHas(k) { try { const db = await idb(); return await new Promise(res => { const q = db.transaction('osm').objectStore('osm').count(k); q.onsuccess = () => res(q.result > 0); q.onerror = () => res(false); }); } catch { return false; } }
async function idbSet(k, v) { try { const db = await idb(); await new Promise((res, rej) => { const t = db.transaction('osm', 'readwrite'); t.objectStore('osm').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); } catch { } } // (resolves once written)
// Squares kept: the most recently used KEEP (when each was last used: USED_KEY in localStorage, so reading one doesn't
// rewrite megabytes); entries saved by older versions of the query, or as whole places before the grid, are dropped.
const KEEP = 60, USED_KEY = 'sedan-map-tiles-used-v1', TILES = CACHE_V + 't15/';
const usedMap = () => { try { return JSON.parse(localStorage.getItem(USED_KEY) || '{}'); } catch { return {}; } };
function markUsed(keys) { const m = usedMap(), now = Date.now(); for (const k of keys) m[k] = now; try { localStorage.setItem(USED_KEY, JSON.stringify(m)); } catch { } }
async function idbPrune() {
  try {
    const s = (await idb()).transaction('osm', 'readwrite').objectStore('osm'), q = s.getAllKeys();
    q.onsuccess = () => {
      const used = usedMap(), tiles = q.result.map(String).filter(k => k.startsWith(TILES)).sort((a, b) => (used[b] || 0) - (used[a] || 0));
      for (const k of q.result) if (!String(k).startsWith(TILES)) s.delete(k);
      for (const k of tiles.slice(KEEP)) { s.delete(k); delete used[k]; }
      try { localStorage.setItem(USED_KEY, JSON.stringify(Object.fromEntries(tiles.slice(0, KEEP).map(k => [k, used[k] || 0])))); } catch { }
    };
  } catch { }
}

// ---------------- Map data download ----------------
// area-fetch.js races the proxy and the Overpass servers and settles for OpenFreeMap's simplified map when they're slow;
// the full map goes on downloading and is saved when it lands. A server that answers 429/406 is left alone for 30 s, as
// the Overpass usage policy asks.
const REST_KEY = 'sedan-overpass-rest-v1';
const restMap = () => { try { return JSON.parse(localStorage.getItem(REST_KEY) || '{}'); } catch { return {}; } };
const restHost = host => { const m = restMap(); m[host] = Date.now() + 30000; try { localStorage.setItem(REST_KEY, JSON.stringify(m)); } catch { } };

// The proxy, a square at a time (all of them at once): { elements, byTile }
const fromProxy = missing => (signal, check) => Promise.all(missing.map(t => fetch(AREA_PROXY + '/tile?x=' + t.x + '&y=' + t.y, { signal }).then(check)))
  .then(replies => ({ elements: mergeTiles(replies.map(r => r.elements)), byTile: new Map(missing.map((t, i) => [t.x + '/' + t.y, replies[i].elements])) }));

// region: area-tiles.js regionAround (its squares, and its middle for the simplified map); status(text) shows progress
// (and may return a promise to wait for a repaint). Resolves to { data, fallback, err, full }: data is the region's
// squares merged; full (with a simplified map only) resolves true once the full map is downloaded and saved, so a
// reload gets it.
export async function loadArea(region, status) {
  const { lat: lat0, lon: lon0, tiles } = region, keys = tiles.map(tileKey);
  const saved = await Promise.all(keys.map(idbGet)), missing = tiles.filter((t, i) => !saved[i]);
  const place = lists => ({ elements: mergeTiles(lists) }), have = saved.filter(Boolean).map(t => t.elements);
  markUsed(keys);
  if (!missing.length) { await status('Loading saved map data…'); return { data: place(have), err: null, fallback: false, full: null }; }
  const { first, full } = fetchArea(lat0, lon0, { fetch, status, rested: h => (restMap()[h] || 0) > Date.now(), rest: restHost,
    query: overpassBoxQuery(boundsOf(missing)), proxyGet: AREA_PROXY ? fromProxy(missing) : null, wait: 70000 }); // (several squares at once: central Paris took ~80 s)
  const saving = full.then(async f => { // (a simplified map isn't kept)
    if (!f.data) return false;
    const by = f.data.byTile ?? splitTiles(f.data.elements, missing);
    await Promise.all(missing.map(t => idbSet(tileKey(t), { elements: by.get(t.x + '/' + t.y) })));
    idbPrune(); return true;
  });
  const r = await first;
  if (r.data && !r.fallback) return { data: place([...have, r.data.elements]), err: null, fallback: false, full: null };
  return { ...r, full: r.fallback ? saving : null };
}

// Whether every one of these squares is saved (crossing into a region that is: no wait, no download)
export const haveTiles = async tiles => (await Promise.all(tiles.map(t => idbHas(tileKey(t))))).every(Boolean);
// Downloads and saves the squares not saved yet, quietly (approaching the edge of the region); resolves true when all are
export async function fetchTiles(region) {
  if (await haveTiles(region.tiles)) return true;
  const r = await loadArea(region, () => {});
  return r.full ? r.full : !!r.data && !r.fallback;
}
