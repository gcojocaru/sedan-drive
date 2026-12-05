// The player's progress kept online in Supabase (setup: supabase/README.md). Each browser signs in anonymously once and
// owns one row of `progress`; a change reads the row, runs the game's own rules on it and writes it back only if
// `version` hasn't moved (compare-and-swap), so two devices can't spend the same cash. Plain fetch, no SDK; the fetch
// and the session storage are passed in, so this stays Node-testable.
// The project and its publishable key: public by design, row level security keeps each player to their own row. null: off.
// turnstile: the CAPTCHA's site key (public too; its secret lives only in Supabase's Attack Protection settings).
export const SUPABASE = { url: 'https://raitjofvmaktxpoxpddz.supabase.co', key: 'sb_publishable_mCa1t_Lfv49NIJ8H3W_9Zg_Z0tJq44h', turnstile: '0x4AAAAAAGhZWR8ZSGWNhsC7' };

// captcha() → a token for the sign-up (Turnstile in the browser), asked only when a browser signs up the first time.
export function onlineStore({ url, key }, { fetch = globalThis.fetch, load, save, now = Date.now, captcha }) {
  let signing = null;
  async function auth(path, body) {
    const r = await fetch(url + '/auth/v1/' + path, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('Online sign-in failed (' + r.status + ')');
    const s = await r.json(), session = { access: s.access_token, refresh: s.refresh_token, expires: s.expires_at * 1000, user: s.user.id };
    save(session);
    return session;
  }
  // Read the session from storage every time: another tab may have refreshed it, and reusing a spent refresh token
  // makes Supabase revoke the whole session. A failed refresh never signs up anew, which would orphan the profile.
  function session() {
    const s = load();
    if (s?.access && s.expires - 60e3 > now()) return s;
    const signup = async () => auth('signup', captcha ? { gotrue_meta_security: { captcha_token: await captcha() } } : {});
    return signing ??= (s?.refresh ? auth('token?grant_type=refresh_token', { refresh_token: s.refresh }) : signup())
      .finally(() => { signing = null; });
  }
  async function rest(method, query, body) {
    const s = await session();
    const r = await fetch(url + '/rest/v1/progress?' + query, { method, body: body && JSON.stringify(body),
      headers: { apikey: key, Authorization: 'Bearer ' + s.access, 'Content-Type': 'application/json', Prefer: 'return=representation' } });
    if (r.status === 409) return []; // another tab inserted the row first
    if (!r.ok) throw new Error('Online save failed (' + r.status + ')');
    return r.json();
  }
  return {
    signedIn: () => !!load()?.refresh,
    // change(record or null) → { state, … } as player-progress.js's actions return; resolves once the row is written
    async transact(change) {
      const { user } = await session();
      for (let tries = 0; tries < 4; tries++) {
        const [row] = await rest('GET', 'select=record,version&user_id=eq.' + user);
        const result = change(row?.record ?? null);
        if (row && result.state === row.record) return result;
        const saved = row ? await rest('PATCH', 'user_id=eq.' + user + '&version=eq.' + row.version, { record: result.state, version: row.version + 1 })
          : await rest('POST', '', { user_id: user, record: result.state, version: 1 });
        if (saved.length) return result;
      }
      throw new Error('Progress kept changing on another device');
    }
  };
}
