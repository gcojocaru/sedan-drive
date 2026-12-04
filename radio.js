// Car radio. Plays through a plain <audio>, which needs no CORS; only HTTPS streams, because the site is served over HTTPS.
// Presets for the test track: Romanian stations, checked Nov 2026. Broadcasters move them; a dead one just shows "no signal".
export const STATIONS = [
  ['Radio România Actualități', 'https://stream4.srr.ro:8443/romania-actualitati'],
  ['Radio România Cultural', 'https://stream4.srr.ro:8443/romania-cultural'],
  ['Radio România Muzical', 'https://stream4.srr.ro:8443/romania-muzical'],
  ['Antena Satelor', 'https://stream4.srr.ro:8443/antena-satelor'],
  ['Europa FM', 'https://astreaming.edi.ro:8443/EuropaFM_aac'],
  ['Virgin Radio', 'https://astreaming.edi.ro:8443/VirginRadio_aac'],
  ['Kiss FM', 'https://live.kissfm.ro/kissfm.aacp'],
  ['Magic FM', 'https://live.magicfm.ro/magicfm.aacp'],
  ['Rock FM', 'https://live.rockfm.ro/rockfm.aacp'],
  ['Pro FM', 'https://edge126.rcs-rds.ro/profm/profm.mp3'],
  ['Digi FM', 'https://edge76.rcs-rds.ro/digifm/digifm.mp3'],
  ['Radio Guerrilla', 'https://live.guerrillaradio.ro:8443/guerrilla.aac'],
];

export const DEFAULT_VOLUME = 0.75;

export function clampVolume(v, fallback = DEFAULT_VOLUME) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
}

export function fadeStep(from, to, progress) {
  const t = Math.max(0, Math.min(1, progress));
  return from + (to - from) * (t * (2 - t));
}

// radio-browser.info: the free community station directory. all.api is round-robin DNS over its mirrors.
const RB = 'https://all.api.radio-browser.info/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=100';

// Stations for a place, most listened-to first: those within 200 km plus the top ones of that country (the country of
// the nearest station that has coordinates; few have them). Same [name, url] shape as STATIONS; [] when nothing is near.
export async function stationsNear(lat, lon, fetchFn = fetch) {
  const get = async q => { const r = await fetchFn(RB + q); if (!r.ok) throw new Error('radio-browser HTTP ' + r.status); return r.json(); };
  const near = await get(`&geo_lat=${lat}&geo_long=${lon}&geo_distance=200000`);
  const cc = near.reduce((a, s) => !a || s.geo_distance < a.geo_distance ? s : a, null)?.countrycode;
  const all = near.concat(cc ? await get('&countrycode=' + cc) : []).sort((a, b) => b.clickcount - a.clickcount);
  const seen = new Set(), out = [];
  for (const s of all) {
    const name = s.name.trim(), url = s.url_resolved;
    if (!name || !url.startsWith('https://') || s.hls || seen.has(name.toLowerCase()) || seen.has(url)) continue; // <audio> can't play HLS
    seen.add(name.toLowerCase()); seen.add(url); out.push([name, url]);
    if (out.length === 30) break;
  }
  return out;
}

// Returns tune(step): +1 / -1 steps off → first station → … → last → off. show(title, note, busy) puts it on screen (radioHud).
// Also exposes tune.select(index), tune.load(), tune.setVolume(v), tune.volume(), tune.state(), tune.subscribe(fn).
// find() gives the station list; it runs on the first tune or load(), and again after it found nothing.
// tuningStatic() plays or fades static on the dial gesture, including while the directory is loading.
export function radio(show, find = async () => STATIONS, tuningStatic = () => {}, opts = {}) {
  const a = new Audio();
  let list = [], found = null, i = -1, tries = 0, live = false;
  let vol = clampVolume(opts.volume, DEFAULT_VOLUME);
  let audioGain = 0, fadeTimer = null;
  let state = { index: -1, list, status: 'off', title: 'Radio off', note: '', busy: false, volume: vol };
  const fadeMs = opts.fadeMs ?? (globalThis.document ? 320 : 0);
  const subs = new Set();
  if (typeof opts.onState === 'function') subs.add(opts.onState);

  const applyVol = () => { a.volume = Math.max(0, Math.min(1, vol * audioGain)); };
  const stopFade = () => { if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = null; } };
  const notify = () => {
    state = { index: i, list, status: state.status, title: state.title, note: state.note, busy: state.busy, volume: vol };
    for (const fn of subs) fn(state);
  };
  const emit = (title, note = '', busy = false, status = state.status) => {
    state = { index: i, list, status, title, note, busy, volume: vol };
    if (busy) show(title, note, true);
    else if (note) show(title, note);
    else show(title);
    for (const fn of subs) fn(state);
  };
  const staticStart = () => {
    if (typeof tuningStatic?.start === 'function') tuningStatic.start(vol);
    else if (typeof tuningStatic === 'function') tuningStatic(vol);
  };
  const staticStop = () => { tuningStatic?.stop?.(); };
  const rampAudio = (to, ms = fadeMs) => {
    stopFade();
    if (ms <= 0 || typeof setInterval !== 'function') { audioGain = to; applyVol(); return; }
    const from = audioGain, t0 = Date.now();
    fadeTimer = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / ms);
      audioGain = fadeStep(from, to, p);
      applyVol();
      if (p >= 1) stopFade();
    }, 16);
  };

  const start = () => {
    stopFade();
    audioGain = 0;
    applyVol();
    a.src = list[i][1];
    a.play().catch(() => {}); // failures arrive as 'error' events below; AbortError = tuned away
  };
  const stopAudio = () => {
    stopFade();
    audioGain = 0;
    applyVol();
    a.pause();
    a.removeAttribute('src');
    a.load(); // load() drops the live stream so it stops downloading
  };
  const setQuietState = (title, note, busy, status) => {
    state = { index: i, list, status, title, note, busy, volume: vol };
    notify();
  };
  const ensureList = async withStatic => {
    if (list.length) return list;
    if (withStatic) {
      staticStart();
      if (!found) emit('Radio', 'Searching for stations…', true, 'searching');
    } else if (!found) {
      setQuietState('Radio off', 'Searching…', true, 'searching');
    }
    list = await (found ??= find().catch(() => []));
    if (!list.length) {
      found = null;
      if (withStatic) { staticStop(); emit('Radio', 'No stations found here', false, 'empty'); }
      else setQuietState('Radio off', 'No stations found', false, 'empty');
      return null;
    }
    return list;
  };
  const tuneTo = index => {
    i = index;
    if (i < 0) { staticStop(); stopAudio(); emit('Radio off', '', false, 'off'); return; }
    tries = 2; live = false; start(); emit(list[i][0], 'Tuning…', true, 'tuning');
  };

  tuningStatic?.setVolume?.(vol);
  applyVol();

  // Chromium sometimes can't decode the first AAC packet it joins a live stream on (PIPELINE_ERROR_DECODE); a fresh connection usually plays.
  a.onerror = () => {
    if (i < 0) return;
    if (tries-- > 0) start();
    else { staticStop(); emit(list[i][0], 'No signal', false, 'error'); }
  };
  a.onplaying = () => {
    if (i >= 0 && !live) {
      live = true;
      staticStop();
      rampAudio(1);
      emit(list[i][0], '', false, 'playing');
    } // only the first time: 'playing' also fires after every stall
  };

  async function tune(step) {
    const searching = !list.length;
    if (searching && !(await ensureList(true))) return;
    const n = list.length + 1;
    const next = ((i + 1 + step) % n + n) % n - 1;
    if (!searching && next >= 0) staticStart();
    tuneTo(next);
  }
  tune.select = async index => {
    if (index < 0) { tuneTo(-1); return; }
    const searching = !list.length;
    if (searching && !(await ensureList(true))) return;
    if (!Number.isInteger(index) || index >= list.length) return;
    if (!searching) staticStart();
    tuneTo(index);
  };
  tune.load = async (force = false) => {
    if (force && !list.length) found = null;
    if (!list.length) {
      const got = await ensureList(false);
      if (got && i < 0) setQuietState('Radio off', '', false, 'off');
    }
    return list;
  };
  tune.setVolume = v => {
    vol = clampVolume(v, vol);
    applyVol();
    tuningStatic?.setVolume?.(vol);
    opts.onVolume?.(vol);
    notify();
    return vol;
  };
  tune.volume = () => vol;
  tune.state = () => ({ ...state, list: [...list] });
  tune.subscribe = fn => { subs.add(fn); fn(tune.state()); return () => subs.delete(fn); };
  return tune;
}

const HUD_CSS = `
.radio-hud{position:fixed;left:20px;top:var(--radio-top,18px);z-index:12;width:296px;max-width:calc(100vw - 40px);background:#13262bf2;border:1px solid #354a4d;border-radius:11px;color:#f2f5f2;box-shadow:0 4px 18px rgba(0,0,0,.35);font:500 13px/1.3 "Helvetica Neue",Helvetica,Arial,sans-serif;pointer-events:auto;user-select:none}
.radio-hud[hidden]{display:none}
.radio-bar{display:flex;align-items:center;gap:8px;padding:7px 9px}
.radio-dot{width:8px;height:8px;flex:none;border-radius:50%;background:#5d7074;transition:background .2s}
.radio-hud[data-status="playing"] .radio-dot{background:#68e6d3;box-shadow:0 0 0 3px rgba(104,230,211,.2)}
.radio-hud[data-status="tuning"] .radio-dot,.radio-hud[data-status="searching"] .radio-dot{background:#ffbd66;animation:radio-pulse .65s ease-in-out infinite alternate}
.radio-hud[data-status="error"] .radio-dot,.radio-hud[data-status="empty"] .radio-dot{background:#ff8a6b}
@keyframes radio-pulse{from{opacity:.35}to{opacity:1}}
.radio-now{flex:1;min-width:0}
.radio-title{font-weight:650;font-size:13px;color:#f2f5f2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.radio-sub{font-size:10.5px;color:#a9bab6;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.radio-hud[data-status="playing"] .radio-sub{color:#68e6d3}
.radio-hud[data-status="tuning"] .radio-sub,.radio-hud[data-status="searching"] .radio-sub{color:#ffbd66}
.radio-hud[data-status="error"] .radio-sub,.radio-hud[data-status="empty"] .radio-sub{color:#ff8a6b}
.radio-btns{display:flex;align-items:center;gap:4px;flex:none}
.radio-hud button{font:inherit;color:#e6edeb;background:#1f3337;border:1px solid #405559;border-radius:7px;cursor:pointer;padding:0;line-height:1}
.radio-hud button:hover{background:#2c4449;border-color:#5a7479}
.radio-hud button:focus-visible,.radio-vol input:focus-visible{outline:2px solid #ffbd66;outline-offset:1px}
.radio-step{width:26px;height:26px;font-size:16px;font-weight:600;display:inline-flex;align-items:center;justify-content:center}
.radio-list-btn{height:26px;padding:0 8px !important;font-size:11.5px !important;font-weight:600;display:inline-flex;align-items:center;gap:4px}
.radio-hud.open .radio-list-btn{background:#ffbd66;color:#211c14;border-color:#ffbd66}
.radio-vol{display:flex;align-items:center;gap:8px;padding:5px 9px 7px;border-top:1px solid #263a3e}
.radio-mute{width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;flex:none}
.radio-vol input[type=range]{flex:1;min-width:0;height:4px;accent-color:#ffbd66;cursor:pointer;margin:0}
.radio-pct{font-size:11.5px;color:#cfe0dc;font-variant-numeric:tabular-nums;min-width:34px;text-align:right}
.radio-drawer{border-top:1px solid #263a3e;padding:6px 8px 8px}
.radio-drawer[hidden]{display:none}
.radio-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;padding:0 2px}
.radio-head span{font-size:11px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:#a9bab6}
.radio-off{padding:3px 8px !important;font-size:11px !important;font-weight:600}
.radio-items{max-height:214px;overflow-y:auto;display:flex;flex-direction:column;gap:3px;padding-right:2px;scroll-padding-block:4px}
.radio-item{display:flex;align-items:center;gap:8px;width:100%;height:28px;flex:none;padding:0 8px !important;text-align:left;background:#1a2b2f !important;border:1px solid transparent !important;border-radius:7px;font-size:12.5px !important}
.radio-item:hover{background:#23393e !important;border-color:#405559 !important}
.radio-item.active{background:#183a39 !important;border-color:#68e6d3 !important;color:#fff !important}
.radio-num{font-size:11px;color:#8fa39f;font-variant-numeric:tabular-nums;width:18px;flex:none}
.radio-item.active .radio-num{color:#68e6d3}
.radio-iname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.radio-tag{font-size:10.5px;font-weight:650;text-transform:uppercase;letter-spacing:.04em;color:#68e6d3;flex:none}
.radio-hud[data-status="tuning"] .radio-item.active .radio-tag{color:#ffbd66}
.radio-hud[data-status="error"] .radio-item.active .radio-tag{color:#ff8a6b}
.radio-msg{padding:10px 6px;text-align:center;color:#a9bab6;font-size:12.5px;display:flex;flex-direction:column;align-items:center;gap:8px}
.radio-retry{padding:5px 12px !important;font-size:12px !important;font-weight:600}
.radio-hud[data-status="off"]:not(.open){width:auto;cursor:pointer}
.radio-hud[data-status="off"]:not(.open) :is(.radio-btns,.radio-vol,.radio-sub){display:none}
.radio-hud[data-status="off"]:not(.open) .radio-bar{padding:6px 11px}
.radio-hud[data-status="off"]:not(.open) .radio-title::after{content:" · Q";color:#a9bab6;font-weight:600}
.touch-ui .radio-hud{left:14px;top:var(--radio-touch-top,12px);width:min(286px,calc(100vw - 190px));z-index:15}
.touch-ui .radio-bar{gap:6px;padding:6px 8px}
.touch-ui .radio-step{width:24px;height:24px}
.touch-ui .radio-list-btn{height:24px;padding:0 7px !important}
.touch-ui .radio-hud:not(.open) .radio-vol{display:none}
@media (max-width:680px){.radio-hud{left:14px;width:min(286px,calc(100vw - 190px))}}
@media (max-width:460px){.radio-list-btn{width:24px;padding:0 !important;justify-content:center}.radio-list-lbl{display:none}}`;

const SPEAKER_ON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
const SPEAKER_OFF = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

// The station display: GTA-style banner on tune + compact Radio HUD (now playing, volume slider, expandable station list).
// Returns show(title, note, busy) with .bind(tune, activate) and .setVisible(bool), keeping drop-in compatibility.
export function radioHud(options = {}) {
  const el = document.body.appendChild(document.createElement('div')), name = el.appendChild(document.createElement('div')), sub = el.appendChild(document.createElement('div'));
  const ink = w => [[w, 0], [-w, 0], [0, w], [0, -w], [w, w], [-w, w], [w, -w], [-w, -w]].map(([x, y]) => `${x}px ${y}px 0 #000`).join(); // outline that works on any font
  el.style.cssText = 'position:fixed;left:0;right:0;top:64px;text-align:center;pointer-events:none;opacity:0;transition:opacity .6s;z-index:10';
  name.style.cssText = `font:italic clamp(30px,4.4vw,54px)/1.1 Impact,Haettenschweiler,"Arial Narrow Bold","Arial Black",sans-serif;letter-spacing:.03em;text-shadow:${ink(2)},0 5px 14px rgba(0,0,0,.55);padding:0 24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis`;
  sub.style.cssText = `margin-top:4px;font:700 12px/1.2 "Helvetica Neue",Arial,sans-serif;letter-spacing:.24em;text-transform:uppercase;color:#fff;text-shadow:${ink(1)}`;
  let timer, blink;
  function show(title, note = '', busy = false) {
    name.textContent = title; sub.textContent = note; name.style.color = busy || note ? '#b4b8bd' : '#f2b02e';
    blink?.cancel(); blink = busy ? name.animate([{ opacity: 1 }, { opacity: .3 }], { duration: 260, iterations: Infinity, direction: 'alternate' }) : null;
    el.style.opacity = 1; clearTimeout(timer); if (!busy) timer = setTimeout(() => el.style.opacity = 0, 3000);
  }

  document.head.appendChild(document.createElement('style')).textContent = HUD_CSS;
  const panel = document.body.appendChild(document.createElement('aside'));
  panel.className = 'radio-hud';
  panel.setAttribute('aria-label', 'Car radio');
  panel.dataset.status = 'off';
  if (options.topOffset != null) panel.style.setProperty('--radio-top', options.topOffset + 'px');
  if (options.touchTopOffset != null) panel.style.setProperty('--radio-touch-top', options.touchTopOffset + 'px');
  if (options.visible === false) panel.hidden = true;

  panel.innerHTML = `
    <div class="radio-bar">
      <span class="radio-dot" aria-hidden="true"></span>
      <div class="radio-now">
        <div class="radio-title" data-r="title">Radio off</div>
        <div class="radio-sub" data-r="sub">Q to tune</div>
      </div>
      <div class="radio-btns">
        <button type="button" class="radio-step" data-r="prev" aria-label="Previous station" title="Previous station (Shift+Q)">&#8249;</button>
        <button type="button" class="radio-step" data-r="next" aria-label="Next station" title="Next station (Q)">&#8250;</button>
        <button type="button" class="radio-list-btn" data-r="toggle" aria-label="Stations" title="Stations" aria-expanded="false" aria-controls="radioStationDrawer">
          <span class="radio-list-lbl" data-r="toggleText">Stations</span><span aria-hidden="true">&#9662;</span>
        </button>
      </div>
    </div>
    <div class="radio-vol">
      <button type="button" class="radio-mute" data-r="mute" aria-label="Mute radio">${SPEAKER_ON}</button>
      <input type="range" min="0" max="100" step="1" value="75" data-r="vol" aria-label="Radio volume">
      <span class="radio-pct" data-r="pct">75%</span>
    </div>
    <div class="radio-drawer" id="radioStationDrawer" data-r="drawer" hidden>
      <div class="radio-head">
        <span data-r="headLabel">${options.label || 'Nearby stations'}</span>
        <button type="button" class="radio-off" data-r="off" hidden>Turn off</button>
      </div>
      <div class="radio-items" data-r="items" role="list"></div>
    </div>`;

  const q = sel => panel.querySelector(`[data-r="${sel}"]`);
  const baseLabel = options.label || 'Nearby stations';
  const titleEl = q('title'), subEl = q('sub'), prevBtn = q('prev'), nextBtn = q('next'), toggleBtn = q('toggle'), headLabel = q('headLabel');
  const muteBtn = q('mute'), volRange = q('vol'), pctEl = q('pct'), drawer = q('drawer'), offBtn = q('off'), itemsEl = q('items');

  let ctrl = null, activateFn = null, open = false, lastNonZero = DEFAULT_VOLUME;

  const statusLabel = s => {
    if (s.status === 'playing') return s.list.length ? `On air · ${s.index + 1}/${s.list.length}` : 'On air';
    if (s.status === 'tuning') return 'Tuning…';
    if (s.status === 'searching') return 'Searching…';
    if (s.status === 'error') return 'No signal';
    if (s.status === 'empty') return 'No stations';
    return s.list.length ? `Off · ${s.list.length} stations` : 'Q to tune';
  };
  const activeTag = s => s.status === 'playing' ? 'Playing' : s.status === 'tuning' ? 'Tuning…' : s.status === 'error' ? 'No signal' : '';

  function render(s) {
    panel.dataset.status = s.status;
    titleEl.textContent = s.title;
    subEl.textContent = statusLabel(s);
    const pct = Math.round(s.volume * 100);
    if (s.volume > 0.01) lastNonZero = s.volume;
    volRange.value = String(pct);
    pctEl.textContent = pct + '%';
    const muted = pct === 0;
    if (muteBtn.dataset.muted !== String(muted)) {
      muteBtn.dataset.muted = String(muted);
      muteBtn.innerHTML = muted ? SPEAKER_OFF : SPEAKER_ON;
      muteBtn.setAttribute('aria-label', muted ? 'Unmute radio' : 'Mute radio');
    }
    headLabel.textContent = s.list.length ? `${baseLabel} · ${s.list.length}` : baseLabel;
    offBtn.hidden = s.index < 0;

    if (s.status === 'searching' && !s.list.length) {
      itemsEl.innerHTML = '<div class="radio-msg">Searching for nearby stations…</div>';
      return;
    }
    if (!s.list.length) {
      itemsEl.innerHTML = s.status === 'empty'
        ? '<div class="radio-msg"><span>No nearby stations found</span><button type="button" class="radio-retry" data-r="retry">Try again</button></div>'
        : '<div class="radio-msg">Press Q or open Stations to load</div>';
      return;
    }
    itemsEl.innerHTML = '';
    const tagText = activeTag(s);
    s.list.forEach(([stationName], idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'radio-item' + (idx === s.index ? ' active' : '');
      btn.dataset.idx = String(idx);
      if (idx === s.index) btn.setAttribute('aria-current', 'true');
      const num = document.createElement('span');
      num.className = 'radio-num';
      num.textContent = String(idx + 1).padStart(2, '0');
      const nm = document.createElement('span');
      nm.className = 'radio-iname';
      nm.textContent = stationName;
      btn.append(num, nm);
      if (idx === s.index && tagText) {
        const tag = document.createElement('span');
        tag.className = 'radio-tag';
        tag.textContent = tagText;
        btn.append(tag);
      }
      itemsEl.append(btn);
    });
  }

  function setOpen(next) {
    open = next;
    drawer.hidden = !open;
    panel.classList.toggle('open', open);
    toggleBtn.setAttribute('aria-expanded', String(open));
    if (open && ctrl && !ctrl.state().list.length) ctrl.load(true);
  }

  panel.addEventListener('click', e => { if (!open && panel.dataset.status === 'off' && !e.target.closest('button')) setOpen(true); }); // the slim chip opens the station list
  prevBtn.onclick = () => { activateFn?.(); ctrl?.tune ? ctrl.tune(-1) : ctrl?.(-1); prevBtn.blur(); };
  nextBtn.onclick = () => { activateFn?.(); ctrl?.tune ? ctrl.tune(1) : ctrl?.(1); nextBtn.blur(); };
  toggleBtn.onclick = () => { setOpen(!open); toggleBtn.blur(); };
  offBtn.onclick = () => { ctrl?.select(-1); offBtn.blur(); };
  muteBtn.onclick = () => {
    activateFn?.();
    if (!ctrl) return;
    const cur = ctrl.volume();
    ctrl.setVolume(cur > 0.01 ? 0 : (lastNonZero > 0.01 ? lastNonZero : DEFAULT_VOLUME));
    muteBtn.blur();
  };
  volRange.addEventListener('input', () => {
    activateFn?.();
    ctrl?.setVolume(Number(volRange.value) / 100);
  });
  volRange.addEventListener('change', () => volRange.blur());
  volRange.addEventListener('pointerup', () => volRange.blur());
  itemsEl.addEventListener('click', e => {
    const retry = e.target.closest('[data-r="retry"]');
    if (retry) { activateFn?.(); ctrl?.load(true); retry.blur(); return; }
    const item = e.target.closest('.radio-item');
    if (!item) return;
    activateFn?.();
    ctrl?.select(Number(item.dataset.idx));
    item.blur();
  });

  show.bind = (radioCtrl, activate) => {
    ctrl = radioCtrl;
    activateFn = activate || null;
    ctrl.subscribe(render);
  };
  show.setVisible = visible => {
    panel.hidden = !visible;
    if (!visible) setOpen(false);
  };
  show.setOpen = setOpen;
  return show;
}
