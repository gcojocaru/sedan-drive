// The Profile panel on the real-map page (Y, or Menu → Profile): the driver's name, level, where the save is kept and
// what they've done. profileView (pure, tested) words a save (player-progress.js's record) for it; profilePanel draws
// it. No DOM at import time.
import { levelOf, JOB_LEVELS } from './delivery.js';
import { logStats } from './delivery-log.js';
import { CARS } from './car-catalog.js';
import { nameField } from './drivers-panel.js';

const SAVED = {
  online: 'Saved online in your profile.',
  browser: 'Saved in this browser.',
  drive: 'Not saved: progress lasts for this drive.'
};
const money = n => '$' + Math.round(n).toLocaleString('en-US');

// state: the save; saved: 'online', 'browser' or 'drive'; bests: best race times (race.js readBests), one record per course;
// account: the online profile's (player-progress.js), null when there's none to sign in to.
export function profileView(state, { saved = 'browser', bests = {}, now = Date.now(), account = null } = {}) {
  const records = Object.values(bests).reduce((n, area) => n + Object.keys(area).length, 0);
  const jobs = state.wallet.jobs, i = levelOf(jobs), up = JOB_LEVELS[i + 1], st = logStats(state.log, now);
  const fares = state.paidTaxiFares?.length ?? 0;
  return {
    name: state.name,
    level: 'Level ' + (i + 1) + ' · ' + JOB_LEVELS[i].name,
    next: up ? up.from - jobs + (up.from - jobs === 1 ? ' delivery' : ' deliveries') + ' to level ' + (i + 2) : 'Top level',
    progress: up ? (jobs - JOB_LEVELS[i].from) / (up.from - JOB_LEVELS[i].from) : 1,
    saved: SAVED[saved] ?? SAVED.browser,
    account: !account ? '' : account.login ? 'Signed in with GitHub as ' + account.login + '.'
      : 'Sign in with GitHub to open this profile on your other devices. If that GitHub account already has a profile, it opens here instead.',
    signIn: !!account && !account.login,
    since: state.since,
    stats: [
      ['Cash', money(state.wallet.cash)], ['Earned in all', money(state.wallet.earned)],
      ['Deliveries', String(jobs)], ['On time', st.n ? Math.round(100 * st.onTime) + '%' : '—'],
      ['Average stars', st.n ? st.stars.toFixed(1) + ' ★' : '—'], ['Best pay', st.n ? money(st.bestPay) : '—'],
      ['Longest round', st.longest ? (st.longest / 1000).toFixed(1) + ' km' : '—'], ['Taxi fares', String(fares)],
      ['Cars', state.cars.length + ' of ' + CARS.length], ['Map squares', String(state.squares.squares.length)],
      ['Course records', String(records)]
    ]
  };
}

// root is the panel's body; rename(name) is called when the name is changed, signIn() for Sign in with GitHub (it leaves
// the page). draw(view) shows a profileView.
export function profilePanel(root, { rename = () => {}, signIn = () => {} } = {}) {
  root.innerHTML = `<label class="setting">Driver name<input type="text" maxlength="24" autocomplete="nickname" spellcheck="false" required data-name></label>
    <p class="profile-level"><strong data-level></strong> <span data-next></span></p>
    <span class="xp" aria-hidden="true"><b data-bar></b></span>
    <dl class="profile-stats"></dl>
    <p class="small"><span data-saved></span> <span data-since></span></p>
    <p class="small" data-account></p>
    <button type="button" class="ghost" data-sign-in hidden>Sign in with GitHub</button>`;
  const $ = s => root.querySelector(s), name = $('[data-name]');
  nameField(name, rename);
  const go = $('[data-sign-in]');
  go.onclick = async () => { go.disabled = true; try { await signIn(); } catch { go.disabled = false; $('[data-account]').textContent = 'Couldn’t reach the sign-in. Try again in a moment.'; } };
  return {
    draw(v) {
      if (document.activeElement !== name) name.value = v.name;
      $('[data-level]').textContent = v.level; $('[data-next]').textContent = v.next;
      $('[data-bar]').style.width = 100 * v.progress + '%';
      $('[data-saved]').textContent = v.saved;
      $('[data-account]').textContent = v.account; $('[data-account]').hidden = !v.account; go.hidden = !v.signIn;
      $('[data-since]').textContent = 'Driving since ' + new Date(v.since).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) + '.';
      $('.profile-stats').replaceChildren(...v.stats.flatMap(([k, val]) => [Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: val })]));
    }
  };
}
