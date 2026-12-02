// Parked radio mode for both drive pages (K): the car stops, the world holds still, the engine and traffic fall silent
// and the render loop stops, while the radio keeps playing. The panel is a full-screen station list with big controls,
// so the radio can be tuned while the city stays frozen behind it. Leaving resumes the page's render loop.
// stationLine(state) is pure: the words the panel shows for a radio state (radio.js's tune.state()).
export function stationLine(state) {
  const s = state?.status || 'off', n = state?.list?.length || 0, i = Number.isInteger(state?.index) ? state.index : -1;
  const live = s === 'playing' ? 'On air' : s === 'tuning' ? 'Tuning' : s === 'searching' ? 'Searching' : s === 'error' ? 'No signal' : s === 'empty' ? 'No stations' : 'Radio off';
  const tag = s === 'playing' ? 'Playing' : s === 'tuning' ? 'Tuning…' : s === 'error' ? 'No signal' : '';
  const note = s === 'playing' ? (n ? `On air · ${i + 1} of ${n}` : 'On air')
    : s === 'tuning' ? 'Tuning…' : s === 'searching' ? 'Searching for stations…'
    : s === 'error' ? 'No signal — try another station' : s === 'empty' ? 'No stations found here'
    : n ? `${n} stations · press Q to tune` : 'Pick a station';
  return { title: state?.title || 'Radio off', live, note, tag, status: s, tuned: n > 0 && i >= 0 };
}

const CSS = `
html.parked-mode body > :not(canvas):not(.parked){visibility:hidden !important}
body > canvas{transition:transform .9s cubic-bezier(.2,.75,.25,1)}
html.parked-mode body > canvas{transform:scale(1.025)}
.parked{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;
  color:#eef5f1;font:500 14px/1.35 "Helvetica Neue",Helvetica,Arial,sans-serif;user-select:none;animation:parked-fade .28s ease-out both;
  background:radial-gradient(ellipse at 50% 42%,rgba(9,16,18,.55),rgba(4,8,10,.9) 72%),linear-gradient(155deg,rgba(8,16,18,.7),rgba(2,5,7,.92))}
.parked[hidden]{display:none}
.parked::before{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 44%,transparent 32%,rgba(0,0,0,.3))}
.parked-card{position:relative;width:min(620px,100%);max-height:calc(100dvh - 32px);display:flex;flex-direction:column;gap:13px;padding:20px;box-sizing:border-box;
  background:rgba(13,25,28,.95);border:1px solid #3b5154;border-radius:16px;overflow:hidden;outline:none;animation:parked-rise .46s cubic-bezier(.18,.9,.28,1.08) both;
  box-shadow:0 24px 80px rgba(0,0,0,.62),0 0 0 1px rgba(104,230,211,.05)}
@keyframes parked-fade{from{opacity:0}to{opacity:1}}
@keyframes parked-rise{from{opacity:0;transform:translateY(18px) scale(.975)}to{opacity:1;transform:none}}
.parked-card::before{content:"";position:absolute;left:20px;top:0;width:54px;height:3px;border-radius:0 0 3px 3px;background:linear-gradient(90deg,#68e6d3,#ffbd66)}
.parked-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.parked-kicker{font-size:10.5px;letter-spacing:.18em;text-transform:uppercase;color:#68e6d3;font-weight:700}
.parked-place{font-size:20px;line-height:1.2;font-weight:650;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:410px}
.parked-clock{flex:none;color:#b9cbc7;font-size:12px;font-variant-numeric:tabular-nums;text-align:right;max-width:190px;line-height:1.35}
.parked-now{position:relative;border:1px solid #2d4347;border-radius:12px;padding:13px 72px 13px 16px;background:linear-gradient(150deg,rgba(104,230,211,.08),rgba(255,189,102,.04));overflow:hidden}
.parked-wave{position:absolute;right:18px;bottom:16px;height:30px;display:flex;align-items:flex-end;gap:3px;opacity:.4;transition:opacity .25s}
.parked-wave i{display:block;width:4px;height:100%;border-radius:2px;background:linear-gradient(180deg,#ffbd66,#68e6d3);transform-origin:bottom;transform:scaleY(.18);animation:parked-eq .9s ease-in-out infinite alternate;animation-play-state:paused}
.parked[data-status="playing"] .parked-wave{opacity:.9}
.parked[data-status="playing"] .parked-wave i,.parked[data-status="tuning"] .parked-wave i,.parked[data-status="searching"] .parked-wave i{animation-play-state:running}
.parked[data-status="tuning"] .parked-wave i,.parked[data-status="searching"] .parked-wave i{background:linear-gradient(180deg,#ffbd66,#ff8a6b);animation-duration:.38s}
.parked-wave i:nth-child(1){animation-duration:.72s;animation-delay:-.1s}
.parked-wave i:nth-child(2){animation-duration:1.05s;animation-delay:-.42s}
.parked-wave i:nth-child(3){animation-duration:.83s;animation-delay:-.25s}
.parked-wave i:nth-child(4){animation-duration:1.18s;animation-delay:-.66s}
.parked-wave i:nth-child(5){animation-duration:.94s;animation-delay:-.08s}
@keyframes parked-eq{0%{transform:scaleY(.16)}55%{transform:scaleY(.95)}100%{transform:scaleY(.32)}}
@media (prefers-reduced-motion:reduce){
  .parked,.parked-card{animation:none}
  body > canvas{transition:none}
  html.parked-mode body > canvas{transform:none}
  .parked-wave i{animation:none !important;transform:scaleY(.35)}
}
.parked-live{display:flex;align-items:center;gap:7px;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;font-weight:700;color:#a9bab6}
.parked-live i{width:8px;height:8px;border-radius:50%;background:#5d7074;flex:none;transition:background .2s}
.parked[data-status="playing"] .parked-live{color:#68e6d3}
.parked[data-status="playing"] .parked-live i{background:#68e6d3;box-shadow:0 0 0 3px rgba(104,230,211,.18)}
.parked[data-status="tuning"] .parked-live,.parked[data-status="searching"] .parked-live{color:#ffbd66}
.parked[data-status="tuning"] .parked-live i,.parked[data-status="searching"] .parked-live i{background:#ffbd66;animation:parked-pulse .65s ease-in-out infinite alternate}
.parked[data-status="error"] .parked-live,.parked[data-status="empty"] .parked-live{color:#ff8a6b}
.parked[data-status="error"] .parked-live i,.parked[data-status="empty"] .parked-live i{background:#ff8a6b}
@keyframes parked-pulse{from{opacity:.35}to{opacity:1}}
.parked-title{display:block;font-size:clamp(22px,4vw,30px);line-height:1.15;font-weight:650;letter-spacing:-.02em;margin-top:7px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#fff}
.parked-note{display:block;color:#9fb3ae;font-size:12.5px;margin-top:4px}
.parked-controls{display:flex;align-items:center;gap:8px}
.parked-controls button{font:inherit;color:#e6edeb;background:#1f3337;border:1px solid #405559;border-radius:9px;cursor:pointer;height:34px;padding:0 12px;font-weight:650}
.parked-controls button:hover{background:#2c4449;border-color:#5a7479}
.parked-controls button:focus-visible,.parked-list button:focus-visible,.parked-drive:focus-visible{outline:2px solid #ffbd66;outline-offset:1px}
.parked-step{width:38px;padding:0 !important;font-size:20px;line-height:1}
.parked-mute{min-width:72px}
.parked-vol{flex:1;display:flex;align-items:center;gap:8px;min-width:0}
.parked-vol input{flex:1;min-width:0;accent-color:#ffbd66;height:4px;margin:0;cursor:pointer}
.parked-pct{font-variant-numeric:tabular-nums;color:#cfe0dc;font-size:12px;min-width:36px;text-align:right}
.parked-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.parked-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:0 2px}
.parked-head span{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#a9bab6;font-weight:700}
.parked-off{font:inherit;color:#e6edeb;background:#1f3337;border:1px solid #405559;border-radius:7px;cursor:pointer;height:26px;padding:0 9px;font-size:11.5px;font-weight:650}
.parked-off:hover{background:#2c4449;border-color:#5a7479}
.parked-list{flex:1;min-height:96px;max-height:min(42vh,300px);overflow-y:auto;display:flex;flex-direction:column;gap:4px;padding-right:2px;overscroll-behavior:contain;scroll-padding-block:4px}
.parked-item{display:flex;align-items:center;gap:10px;width:100%;height:36px;flex:none;padding:0 10px;text-align:left;background:#182a2e;border:1px solid transparent;color:#e6edeb;border-radius:8px;font:600 13px/1 "Helvetica Neue",Helvetica,Arial,sans-serif;cursor:pointer}
.parked-item:hover{background:#223a3f;border-color:#405559}
.parked-item.is-on{background:#163432;border-color:#68e6d3;color:#fff}
.parked-num{font-size:11px;color:#8fa39f;font-variant-numeric:tabular-nums;width:22px;flex:none}
.parked-item.is-on .parked-num{color:#68e6d3}
.parked-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.parked-tag{font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:#68e6d3;flex:none}
.parked[data-status="tuning"] .parked-item.is-on .parked-tag{color:#ffbd66}
.parked[data-status="error"] .parked-item.is-on .parked-tag{color:#ff8a6b}
.parked-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#a9bab6;font-size:13px;text-align:center;padding:18px 8px}
.parked-retry{font:inherit;color:#e6edeb;background:#1f3337;border:1px solid #405559;border-radius:8px;cursor:pointer;padding:7px 14px;font-size:12.5px;font-weight:650}
.parked-retry:hover{background:#2c4449;border-color:#5a7479}
.parked-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:1px solid #263a3e;padding-top:12px;flex-wrap:wrap}
.parked-drive{background:linear-gradient(180deg,#ffcf87,#e9a84d);color:#241a09;border:1px solid #ffd79c;border-radius:10px;padding:10px 18px;font:inherit;font-weight:700;cursor:pointer;box-shadow:0 4px 16px rgba(255,189,102,.2)}
.parked-drive:hover{background:linear-gradient(180deg,#ffd99a,#f0b35a)}
.parked-drive kbd{font:inherit;font-size:11px;border:1px solid rgba(36,26,9,.3);border-radius:4px;padding:1px 5px;margin-left:4px}
.parked-hint{font-size:11.5px;color:#8fa39f;flex:1;min-width:190px;text-align:right}
@media (max-width:560px){.parked{padding:10px}.parked-card{max-height:calc(100dvh - 20px);padding:16px;gap:11px}.parked-place{font-size:17px;max-width:58vw}.parked-clock{font-size:11px;max-width:36vw}.parked-title{font-size:22px}.parked-list{max-height:none;min-height:80px}.parked-hint{display:none}}
@media (max-height:620px){.parked-list{max-height:min(28vh,190px)}.parked-card{gap:9px;padding:14px}.parked-title{font-size:21px}}
`;

export function parkedMode({ tune, place = () => '', clock = () => '', can = () => true, onEnter = () => {}, onLeave = () => {} } = {}) {
  if (!document.getElementById('parked-style')) {
    const style = document.createElement('style'); style.id = 'parked-style'; style.textContent = CSS; document.head.append(style);
  }
  const root = document.body.appendChild(document.createElement('section'));
  root.className = 'parked'; root.hidden = true; root.tabIndex = -1;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Parked: car radio');
  root.dataset.status = 'off';
  root.innerHTML = `<div class="parked-card">
    <header class="parked-top">
      <div><span class="parked-kicker">Parked</span><div class="parked-place" data-r="place"></div></div>
      <div class="parked-clock" data-r="clock"></div>
    </header>
    <section class="parked-now" aria-live="polite">
      <span class="parked-live"><i aria-hidden="true"></i><span data-r="status">Radio off</span></span>
      <strong class="parked-title" data-r="title">Radio off</strong>
      <span class="parked-note" data-r="note"></span>
      <span class="parked-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
    </section>
    <div class="parked-controls">
      <button type="button" class="parked-step" data-a="prev" aria-label="Previous station" title="Previous station (Shift+Q)">&#8249;</button>
      <button type="button" class="parked-step" data-a="next" aria-label="Next station" title="Next station (Q)">&#8250;</button>
      <button type="button" class="parked-mute" data-a="mute" aria-label="Mute radio" aria-pressed="false">Mute</button>
      <label class="parked-vol"><span class="parked-sr">Volume</span><input type="range" min="0" max="100" step="1" value="75" data-r="vol" aria-label="Radio volume"><span class="parked-pct" data-r="pct">75%</span></label>
    </div>
    <div class="parked-head"><span data-r="head">Stations</span><button type="button" class="parked-off" data-a="off" hidden>Turn off</button></div>
    <div class="parked-list" data-r="list" role="list"></div>
    <footer class="parked-foot">
      <button type="button" class="parked-drive" data-a="drive">Drive on <kbd>K</kbd></button>
      <span class="parked-hint">The engine is off and the city holds still. Esc also drives on.</span>
    </footer>
  </div>`;

  const q = sel => root.querySelector(`[data-r="${sel}"]`), byAction = a => root.querySelector(`[data-a="${a}"]`);
  const placeEl = q('place'), clockEl = q('clock'), statusEl = q('status'), titleEl = q('title'), noteEl = q('note');
  const headEl = q('head'), listEl = q('list'), volEl = q('vol'), pctEl = q('pct'), muteBtn = byAction('mute'), offBtn = byAction('off');
  const read = v => typeof v === 'function' ? v() : v;
  const P = { on: false };
  let lastNonZero = 0.75, listSig = '';

  function render(state = tune.state()) {
    const L = stationLine(state), n = state.list?.length || 0, i = state.index ?? -1;
    root.dataset.status = L.status;
    statusEl.textContent = L.live; titleEl.textContent = L.title; noteEl.textContent = L.note;
    headEl.textContent = n ? `Stations · ${n}` : 'Stations';
    offBtn.hidden = i < 0;
    const pct = Math.round((state.volume ?? 0) * 100);
    if (state.volume > 0.01) lastNonZero = state.volume;
    volEl.value = String(pct); pctEl.textContent = pct + '%';
    const muted = pct === 0;
    muteBtn.textContent = muted ? 'Unmute' : 'Mute';
    muteBtn.setAttribute('aria-label', muted ? 'Unmute radio' : 'Mute radio');
    muteBtn.setAttribute('aria-pressed', String(muted));
    const sig = L.status + '|' + i + '|' + L.tag + '|' + state.list.map(([name]) => name).join('\n');
    if (sig === listSig) return;
    listSig = sig;
    const hadFocus = listEl.contains(document.activeElement);
    listEl.replaceChildren();
    if (!n) {
      const empty = document.createElement('div'); empty.className = 'parked-empty';
      if (L.status === 'searching') empty.textContent = 'Searching for stations…';
      else if (L.status === 'empty') {
        empty.append('No stations found near here.');
        const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'parked-retry'; retry.dataset.a = 'retry'; retry.textContent = 'Try again'; empty.append(retry);
      } else empty.textContent = 'Press Q or the arrows to find stations.';
      listEl.append(empty);
    } else {
      state.list.forEach(([name], idx) => {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'parked-item' + (idx === i ? ' is-on' : ''); btn.dataset.i = String(idx);
        if (idx === i) btn.setAttribute('aria-current', 'true');
        const num = document.createElement('span'); num.className = 'parked-num'; num.textContent = String(idx + 1).padStart(2, '0');
        const nm = document.createElement('span'); nm.className = 'parked-name'; nm.textContent = name;
        btn.append(num, nm);
        if (idx === i && L.tag) { const tag = document.createElement('span'); tag.className = 'parked-tag'; tag.textContent = L.tag; btn.append(tag); }
        listEl.append(btn);
      });
    }
    if (hadFocus) listEl.querySelector('.is-on')?.focus({ preventScroll: true });
  }

  const mute = () => {
    const v = tune.volume();
    tune.setVolume(v > 0.01 ? 0 : (lastNonZero > 0.01 ? lastNonZero : 0.75));
  };

  function enter() {
    if (P.on || !can()) return false;
    P.on = true;
    placeEl.textContent = read(place) || '';
    clockEl.textContent = read(clock) || '';
    root.hidden = false;
    document.documentElement.classList.add('parked-mode');
    render();
    try { const loading = tune.load(); loading?.catch?.(() => {}); } catch {}
    onEnter();
    root.focus({ preventScroll: true });
    return true;
  }
  function leave() {
    if (!P.on) return;
    P.on = false;
    root.hidden = true;
    listSig = '';
    document.documentElement.classList.remove('parked-mode');
    if (root.contains(document.activeElement)) document.activeElement.blur();
    onLeave();
  }

  byAction('prev').onclick = () => tune(-1);
  byAction('next').onclick = () => tune(1);
  muteBtn.onclick = mute;
  offBtn.onclick = () => tune.select(-1);
  byAction('drive').onclick = leave;
  volEl.addEventListener('input', () => tune.setVolume(Number(volEl.value) / 100));
  volEl.addEventListener('change', () => volEl.blur());
  listEl.addEventListener('click', e => {
    const retry = e.target.closest('[data-a="retry"]');
    if (retry) { tune.load(true); return; }
    const item = e.target.closest('.parked-item');
    if (item) tune.select(Number(item.dataset.i));
  });
  tune.subscribe(render);

  addEventListener('keydown', e => {
    if (!P.on || e.metaKey || e.ctrlKey || e.altKey) return;
    let handled = true;
    switch (e.code) {
      case 'KeyK': case 'Escape': leave(); break;
      case 'KeyQ': tune(e.shiftKey ? -1 : 1); break;
      case 'ArrowUp': tune(-1); break;
      case 'ArrowDown': tune(1); break;
      case 'ArrowLeft': tune.setVolume(tune.volume() - 0.05); break;
      case 'ArrowRight': tune.setVolume(tune.volume() + 0.05); break;
      case 'KeyM': mute(); break;
      default: handled = false;
    }
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  P.enter = enter;
  P.leave = leave;
  P.toggle = () => P.on ? leave() : enter();
  P.render = render;
  return P;
}
