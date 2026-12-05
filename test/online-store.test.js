import test from 'node:test';
import assert from 'node:assert/strict';
import { onlineStore } from '../online-store.js';

// Supabase as far as the game uses it: anonymous sign-up, refresh, and one table with a version for compare-and-swap.
function fakeSupabase() {
  const rows = new Map(), calls = [];
  let users = 0;
  const res = (status, data) => ({ ok: status < 300, status, json: async () => structuredClone(data) });
  const fetch = async (address, { method, body }) => {
    await null; // (answers arrive later, so two changes interleave)
    const { pathname, searchParams } = new URL(address), json = body && JSON.parse(body);
    calls.push(method + ' ' + pathname);
    if (pathname === '/auth/v1/signup') { users++; return res(200, { access_token: 'a' + users, refresh_token: 'r' + users, expires_at: 2e9, user: { id: 'u' + users } }); }
    if (pathname === '/auth/v1/token') return json.refresh_token === 'spent' ? res(400, {})
      : res(200, { access_token: 'fresh', refresh_token: 'r9', expires_at: 2e9, user: { id: 'u1' } });
    const user = searchParams.get('user_id')?.slice(3), row = rows.get(user ?? json.user_id);
    if (method === 'GET') return res(200, row ? [row] : []);
    if (method === 'POST') { if (row) return res(409, {}); rows.set(json.user_id, json); return res(201, [json]); }
    if (!row || row.version !== +searchParams.get('version').slice(3)) return res(200, []);
    rows.set(user, { ...row, ...json });
    return res(200, [json]);
  };
  return { fetch, rows, calls, users: () => users };
}
const memory = (s = null) => ({ load: () => s, save: v => { s = v; }, get: () => s });
const count = c => ({ state: { n: (c?.n ?? 0) + 1 } });

test('signs up once, inserts the row, and two changes at once both land', async () => {
  const sb = fakeSupabase(), saved = memory(), store = onlineStore({ url: 'https://p.test', key: 'k' }, { fetch: sb.fetch, ...saved });
  await Promise.all([store.transact(count), store.transact(count)]);
  assert.equal(sb.users(), 1);
  assert.deepEqual(sb.rows.get('u1').record, { n: 2 });
  assert.equal(store.signedIn(), true);
});

test('a change that leaves the record as it was writes nothing', async () => {
  const sb = fakeSupabase(), store = onlineStore({ url: 'https://p.test', key: 'k' }, { fetch: sb.fetch, ...memory() });
  await store.transact(count);
  const writes = () => sb.calls.filter(c => /PATCH|POST \/rest/.test(c)).length, before = writes();
  assert.deepEqual((await store.transact(state => ({ state }))).state, { n: 1 });
  assert.equal(writes(), before);
});

test('an expired session is refreshed from storage; a refused refresh fails without a new profile', async () => {
  const sb = fakeSupabase(), saved = memory({ access: 'old', refresh: 'r1', expires: 0, user: 'u1' });
  const store = onlineStore({ url: 'https://p.test', key: 'k' }, { fetch: sb.fetch, ...saved });
  await store.transact(count);
  assert.equal(saved.get().access, 'fresh');
  const lost = memory({ access: 'old', refresh: 'spent', expires: 0, user: 'u1' });
  await assert.rejects(onlineStore({ url: 'https://p.test', key: 'k' }, { fetch: sb.fetch, ...lost }).transact(count), /sign-in failed/);
  assert.equal(sb.users(), 0);
});

test('the first sign-up sends a CAPTCHA token; a refresh asks for none', async () => {
  const sb = fakeSupabase(), bodies = [], saved = memory(), seen = sb.fetch;
  sb.fetch = (address, init) => { if (address.includes('/auth/')) bodies.push(JSON.parse(init.body)); return seen(address, init); };
  let asked = 0;
  const store = onlineStore({ url: 'https://p.test', key: 'k' }, { fetch: sb.fetch, ...saved, captcha: async () => (asked++, 'tok') });
  await store.transact(count);
  assert.deepEqual(bodies[0], { gotrue_meta_security: { captcha_token: 'tok' } });
  saved.save({ ...saved.get(), expires: 0 });
  await store.transact(count);
  assert.equal(asked, 1);
  assert.deepEqual(bodies[1], { refresh_token: 'r1' });
});
