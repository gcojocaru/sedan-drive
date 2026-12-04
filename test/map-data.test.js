import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { regionAround } from '../area-tiles.js';
import { fetchTiles, haveTiles, loadArea } from '../map-data.js';
import { FALLBACK_TILEJSON, COUNTRY_LOOKUP } from '../vector-fallback.js';

const region = regionAround(45, 26), elements = [{ type: 'area', id: 1 }];
const fullReply = { ok: true, json: async () => ({ elements }) };

function installCache(t, indexedDB) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDB });
  t.after(() => previous ? Object.defineProperty(globalThis, 'indexedDB', previous) : delete globalThis.indexedDB);
}

function controlledCache(t) {
  const values = new Map(), pending = [];
  function request(result) {
    const r = { result };
    queueMicrotask(() => r.onsuccess?.());
    return r;
  }
  installCache(t, { open: () => request({
    close() {},
    transaction() {
      const writes = new Map();
      const store = {
        get: key => request(values.get(key)),
        count: key => request(Number(values.has(key))),
        getAllKeys: () => request([...values.keys()]),
        put(value, key) {
          if (!writes.size) pending.push({ transaction, writes });
          writes.set(key, value);
        },
      };
      const transaction = { objectStore: () => store };
      return transaction;
    },
  }) });
  return outcome => {
    assert.ok(pending.length, 'the download reached IndexedDB');
    for (const { transaction, writes } of pending.splice(0)) {
      if (outcome === 'complete') for (const [key, value] of writes) values.set(key, value);
      transaction['on' + outcome]?.();
    }
  };
}

test('full map data can render without IndexedDB and does not count as saved', async t => {
  installCache(t, undefined);
  t.mock.method(globalThis, 'fetch', async () => fullReply);

  const loaded = await loadArea(region, () => {});
  assert.deepEqual(loaded.data.elements, elements);
  assert.equal(loaded.fallback, false);
  assert.equal(await loaded.cacheReady, false);
  assert.equal(await haveTiles(region.tiles), false);
  assert.equal(await fetchTiles(region), false);
});

test('full map data is available while its cache write is still pending', { timeout: 1000 }, async t => {
  const finishWrite = controlledCache(t);
  const fetch = t.mock.method(globalThis, 'fetch', async () => fullReply);

  const loaded = await loadArea(region, () => {});
  assert.deepEqual(loaded.data.elements, elements);
  assert.equal(loaded.full, null);
  assert.equal(await haveTiles(region.tiles), false);
  finishWrite('complete');
  assert.equal(await loaded.cacheReady, true);

  const downloads = fetch.mock.callCount();
  const reloaded = await loadArea(region, () => {});
  assert.deepEqual(reloaded.data.elements, elements);
  assert.equal(await reloaded.cacheReady, true);
  assert.equal(fetch.mock.callCount(), downloads);
});

for (const outcome of ['complete', 'abort', 'error']) {
  test(`prefetch reports readiness after the IndexedDB transaction emits ${outcome}`, { timeout: 1000 }, async t => {
    const finishWrite = controlledCache(t);
    const fetch = t.mock.method(globalThis, 'fetch', async () => fullReply);

    let ready;
    const prefetch = fetchTiles(region).then(ok => { ready = ok; });
    await setImmediate();
    assert.equal(ready, undefined, 'prefetch is still pending before the write settles');
    assert.equal(await haveTiles(region.tiles), false);
    finishWrite(outcome);
    await prefetch;
    const saved = outcome === 'complete';
    assert.equal(ready, saved);
    assert.equal(await haveTiles(region.tiles), saved);
    if (saved) {
      const downloaded = fetch.mock.callCount();
      assert.equal(await fetchTiles(region), true);
      assert.equal(fetch.mock.callCount(), downloaded, 'prefetch reuses saved squares');
    }
  });
}

for (const outcome of ['complete', 'abort']) {
  const title = outcome === 'complete' ? 'a simplified map can be replaced after the full map is saved' : 'an aborted full-map write keeps the simplified map in use';
  test(title, { timeout: 1000 }, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const finishWrite = controlledCache(t);
    const download = Promise.withResolvers();
    t.mock.method(globalThis, 'fetch', async url => {
      if (url === FALLBACK_TILEJSON) return { json: async () => ({ tiles: ['https://tiles.test/{z}/{x}/{y}'] }) };
      if (new URL(url).host === 'tiles.test') return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) };
      if (url.startsWith(COUNTRY_LOOKUP)) return { ok: true, json: async () => ({}) };
      return download.promise;
    });

    const loading = loadArea(region, () => {});
    await setImmediate();
    t.mock.timers.tick(15000);
    const loaded = await loading;
    assert.equal(loaded.fallback, true);
    assert.deepEqual(loaded.data.elements, []);

    download.resolve(fullReply);
    await setImmediate();
    assert.equal(await haveTiles(region.tiles), false);
    finishWrite(outcome);
    assert.equal(await loaded.full, outcome === 'complete');
    assert.equal(await haveTiles(region.tiles), outcome === 'complete');
  });
}
