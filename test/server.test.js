import { test, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.PORT = '0';
const { server } = await import('../server.js');
await new Promise((r) => server.listening ? r() : server.once('listening', r));
after(() => { server.closeAllConnections(); server.close(); });
const base = `http://127.0.0.1:${server.address().port}`;

test('serves the repo uncached with the right types', async () => {
  const page = await fetch(`${base}/Drive%20Real%20Map.html`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.match((await fetch(`${base}/storage.js`)).headers.get('content-type'), /text\/javascript/);
  assert.match(await (await fetch(`${base}/`)).text(), /<html/i);
  assert.equal((await fetch(`${base}/nope.js`)).status, 404);
});

test('stays inside the repo', async () => {
  for (const p of ['..%2F..%2F..%2Fetc%2Fhosts', '..%2f'.repeat(12) + 'etc%2fpasswd', '%2e%2e%2f%2e%2e%2fpackage.json'])
    assert.equal((await fetch(`${base}/${p}`)).status, 403, p);
  for (const p of ['.git/HEAD', '.gitignore', '.claude/launch.json', '%2Egit/config', 'models/.hidden'])
    assert.equal((await fetch(`${base}/${p}`)).status, 403, p); // (hidden files and folders: never shared)
});
