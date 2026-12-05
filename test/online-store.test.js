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

// GitHub's round trip, as the page sees it: an address to go to, then a query on the way back.
function fakeAuth({ linkedElsewhere = false } = {}) {
  const seen = [];
  const res = data => ({ ok: true, status: 200, json: async () => data });
  const fetch = async (address, { method = 'GET', headers, body } = {}) => {
    const { pathname, searchParams } = new URL(address);
    seen.push({ method, pathname, auth: headers.Authorization, query: Object.fromEntries(searchParams), body: body && JSON.parse(body) });
    if (pathname === '/auth/v1/user/identities/authorize') return res({ url: 'https://accounts.test/?link=1' });
    if (pathname === '/auth/v1/token') return res({ access_token: 'g', refresh_token: 'gr', expires_at: 2e9, user: { id: linkedElsewhere ? 'u2' : 'u1', email: 'ana@example.com', is_anonymous: false, user_metadata: { user_name: 'ana' } } });
    throw new Error('unexpected ' + pathname);
  };
  return { fetch, seen };
}
const anonymous = { access: 'a1', refresh: 'r1', expires: 2e9 * 1000, user: 'u1', login: null };

test('GitHub: an anonymous profile is linked (same user, progress kept), the PKCE verifier proves the code, and the place comes back', async () => {
  const sb = fakeAuth(), session = memory(anonymous), trip = memory();
  const store = onlineStore({ url: 'https://p.test', key: 'k' }, { fetch: sb.fetch, ...session, trip, now: () => 0 });
  assert.deepEqual(store.account(), { login: null });
  const go = await store.signIn('github', 'https://game.test/Drive.html?race=3#48.8,2.3|Paris');
  assert.equal(go, 'https://accounts.test/?link=1');
  const ask = sb.seen[0];
  assert.equal(ask.auth, 'Bearer a1');
  assert.equal(ask.query.redirect_to, 'https://game.test/Drive.html?race=3', 'the provider gets no #place');
  assert.equal(ask.query.code_challenge_method, 's256');
  const { verifier } = trip.get();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  assert.equal(ask.query.code_challenge, Buffer.from(digest).toString('base64url'));

  assert.equal(await store.finish(new URLSearchParams('race=3')), null, 'not a return');
  const back = await store.finish(new URLSearchParams('race=3&code=c1'));
  assert.deepEqual(back, { back: 'https://game.test/Drive.html?race=3#48.8,2.3|Paris' });
  assert.deepEqual(sb.seen.at(-1).body, { auth_code: 'c1', code_verifier: verifier });
  assert.deepEqual(store.account(), { login: 'ana' });
  assert.equal(session.get().user, 'u1');
  assert.equal(trip.get(), null, 'the trip is over');
  assert.equal(await store.finish(new URLSearchParams('code=c1')), null, 'and only finishes once');
});

test('GitHub: an account that already has a profile goes round again to sign in to it; a cancel says so', async () => {
  const sb = fakeAuth({ linkedElsewhere: true }), session = memory(anonymous), trip = memory();
  const store = onlineStore({ url: 'https://p.test', key: 'k' }, { fetch: sb.fetch, ...session, trip, now: () => 0 });
  await store.signIn('github', 'https://game.test/D.html#1,2|X');
  const again = await store.finish(new URLSearchParams('error=server_error&error_code=identity_already_exists'));
  assert.match(again.go, /^https:\/\/p\.test\/auth\/v1\/authorize\?provider=github&redirect_to=https%3A%2F%2Fgame\.test%2FD\.html&code_challenge=/);
  assert.equal(trip.get().link, false);
  assert.deepEqual(await store.finish(new URLSearchParams('code=c2')), { back: 'https://game.test/D.html#1,2|X' });
  assert.equal(session.get().user, 'u2', 'now on the profile that account had');

  await store.signIn('github', 'https://game.test/D.html');
  assert.deepEqual(await store.finish(new URLSearchParams('error=access_denied')), { back: 'https://game.test/D.html', problem: 'Sign-in was cancelled.' });
});

test('GitHub: with no profile in this browser yet, it signs in straight away', async () => {
  const store = onlineStore({ url: 'https://p.test', key: 'k' }, { fetch: fakeAuth().fetch, ...memory(), trip: memory() });
  assert.equal(store.account(), null);
  assert.match(await store.signIn('github', 'https://game.test/'), /\/auth\/v1\/authorize\?provider=github/);
});
