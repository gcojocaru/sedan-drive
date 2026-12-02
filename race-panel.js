// The Races panel on the real-map page (F, or the Race button), and the small card that celebrates a finish. It lists
// the area's shared A→B sprints with their best times, the start line and the nearby drivers racing the same
// course, and a custom A→B course set with the car. The words live here; the driving and the 3D markers are in
// drive-map.js and race-hud.js.
import { formatTime, bestOf } from './race.js';

const CSS = `
#race{width:min(31rem,calc(100% - 32px))}
.race-intro{margin:8px 0 0;color:#a9bab6;font-size:13px;line-height:1.45}
.race-list{display:flex;flex-direction:column;gap:7px;margin-top:14px}
.race-row{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(180,220,214,.1)}
.race-row-main{min-width:0;flex:1}
.race-row strong{display:block;font-size:14.5px;color:#eff3ef;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.race-row small{display:block;margin-top:3px;color:#a9bab6;font-size:12px;line-height:1.35}
.race-row .race-go{flex:none;min-height:34px;padding:7px 14px;border-radius:8px;background:linear-gradient(180deg,#ffcf87,#e9a84d);border:1px solid #ffd79c;color:#241a09;font-weight:650;box-shadow:0 2px 10px rgba(255,189,102,.18)}
.race-row .race-go:hover{background:linear-gradient(180deg,#ffd99a,#f0b35a)}
.race-empty{margin:14px 0 0;color:#a9bab6;font-size:13.5px}
.race-head{font-size:11px;text-transform:uppercase;letter-spacing:.1em;font-weight:700;color:#88a5a0;margin:20px 0 9px}
.race-custom{display:flex;flex-wrap:wrap;gap:8px}
.race-custom button{min-height:38px;padding:8px 13px;border-radius:9px;border:1px solid #516365;background:#293739;color:#eff3ef;font-size:13px;font-weight:600}
.race-custom button:hover{background:#364748;border-color:#68e6d3}
.race-custom button.on{background:rgba(104,230,211,.14);border-color:#68e6d3;color:#c5fff2}
.race-custom button.start{background:linear-gradient(180deg,#ffcf87,#e9a84d);border-color:#ffd79c;color:#241a09;margin-left:auto}
.race-custom button:disabled{background:#2c3c3f;border-color:#3a4b4e;color:#8fa3a0}
.race-custom-note{margin:9px 0 0;color:#a9bab6;font-size:12.5px;line-height:1.45}
.race-live{margin-top:12px;padding:12px 14px;border-radius:11px;background:linear-gradient(135deg,rgba(13,32,35,.94),rgba(9,18,21,.9));border:1px solid rgba(255,189,102,.4)}
.race-live-title{margin:0;font-size:13.5px;font-weight:650;color:#effaf7}
.race-clock{margin:5px 0 0;font-size:28px;font-weight:700;letter-spacing:-.02em;color:#ffbd66;font-variant-numeric:tabular-nums;line-height:1.1}
.race-live small.race-sub{display:block;margin-top:3px;color:#cfe0dc;font-size:12.5px}
.race-standings{list-style:none;margin:11px 0 0;padding:0;display:flex;flex-direction:column;gap:4px}
.race-standings li{display:flex;align-items:center;gap:9px;padding:5px 8px;border-radius:7px;background:rgba(255,255,255,.04);font-size:13px;color:#eff3ef}
.race-standings li.me{background:rgba(104,230,211,.13);border:1px solid rgba(104,230,211,.32)}
.race-standings li span{flex:none;width:18px;color:#88a5a0;font-variant-numeric:tabular-nums}
.race-standings li b{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.race-standings li small{flex:none;color:#a9bab6;font-variant-numeric:tabular-nums}
.race-live-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:11px}
.race-live-actions button{min-height:36px;padding:7px 13px;border-radius:8px;border:1px solid #516365;background:#293739;color:#eff3ef;font-size:13px;font-weight:600}
.race-live-actions button:hover{background:#364748;border-color:#68e6d3}
.race-live-actions button.again{background:#ffbd66;border-color:#ffd79c;color:#211c14}
.race-result{position:fixed;left:50%;top:12%;transform:translateX(-50%);z-index:9;min-width:240px;max-width:calc(100vw - 32px);box-sizing:border-box;padding:14px 24px 16px;border-radius:12px;background:#13262bf0;border-top:4px solid #ffbd66;color:#eff3ef;box-shadow:0 4px 18px rgba(0,0,0,.5);pointer-events:none;text-align:center;font:500 15px/1.4 "Helvetica Neue",Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums}
.race-result[hidden]{display:none}
.race-result h2{margin:0 0 4px;font-size:16px;font-weight:600;color:#ffe2ad}
.race-result-time{font-size:40px;font-weight:700;color:#ffbd66;line-height:1.15}
.race-result small{display:block;margin-top:5px;color:#a6efdf;font-size:12.5px}
.race-up:not(.touch-ui) .toasts{top:62%}
@media (orientation:portrait){.race-up.touch-ui .toasts{top:60%}}
@media (prefers-reduced-motion:reduce){.race-result{animation:none}}
.touch-ui #race{width:calc(100% - 24px)}
`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const distance = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km';

// root is the panel's body. start(i), custom(), setStart(), setFinish(), leave(), again() are called by its buttons.
// draw(view): courses, bests and area (race.js), race (the live one, or null), racers (standings, race.js) and custom
// ({ a, b, course }). showResult({ time, best, improved, rank, total }) is the card after a finish.
export function racePanel(root, { start = () => {}, custom = () => {}, setStart = () => {}, setFinish = () => {}, leave = () => {}, again = () => {}, go = () => {}, invite = () => {} } = {}) {
  document.head.appendChild(document.createElement('style')).textContent = CSS;
  let card = null, hideTimer = 0, drawn = '';
  function hide() { clearTimeout(hideTimer); if (card) card.hidden = true; document.documentElement.classList.remove('race-up'); }
  function showResult({ time, best, improved = false, rank = 0, total = 0 } = {}) {
    if (!card) {
      card = document.body.appendChild(document.createElement('div')); card.className = 'race-result'; card.setAttribute('role', 'status'); card.setAttribute('aria-live', 'polite');
    }
    const place = rank && total > 1 ? 'P' + rank + ' of ' + total + ' · ' : '';
    card.innerHTML = '<h2>Race finished</h2><div class="race-result-time">' + formatTime(time) + '</div><small>' + place + (improved ? 'New best!' : 'Best ' + formatTime(best)) + '</small>';
    card.hidden = false; document.documentElement.classList.add('race-up');
    clearTimeout(hideTimer); hideTimer = setTimeout(hide, 5500);
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button[data-race]'); if (!b) return;
    const act = b.dataset.race;
    if (act === 'start') start(+b.dataset.i);
    else if (act === 'custom') custom();
    else if (act === 'set-a') setStart();
    else if (act === 'set-b') setFinish();
    else if (act === 'leave') leave();
    else if (act === 'again') again();
    else if (act === 'go') go();
    else if (act === 'invite') invite();
  });
  function draw({ courses = [], bests = {}, area = '', race = null, racers = [], custom: own = {} } = {}) {
    const sig = JSON.stringify([courses.map(c => [c.name, c.metres]), area, bests[area], race && [race.course.name, race.phase, race.host, race.invited, race.me, Math.ceil(race.remaining ?? 0), Math.ceil(race.time ?? 0), race.result?.time],
      racers.map(r => [r.name, r.done, r.time, Math.round(r.along ?? 0)]), own.a && [own.a.x, own.a.z], own.b && [own.b.x, own.b.z], own.course?.metres]);
    if (sig === drawn) return;
    drawn = sig;
    const live = race ? (() => {
      const waiting = race.invited && race.host && race.host !== race.me;
      const head = race.phase === 'ready' ? 'Ready'
        : race.phase === 'countdown' ? 'Start in ' + Math.max(1, Math.ceil(race.remaining ?? 0))
        : race.phase === 'racing' ? formatTime(race.time ?? 0)
        : 'Finished · ' + formatTime(race.result?.time ?? 0);
      const sub = race.phase === 'ready'
        ? (waiting ? 'Waiting for ' + esc(race.host) + ' to start. You go when they do, or start anyway.' : 'You are on the start line. Start when you are ready, or copy the invite so friends can join.')
        : race.phase === 'countdown' ? '3-2-1… the car is held until GO.'
        : race.phase === 'racing' ? (racers.length > 1 ? 'Racing ' + (racers.length - 1) + ' other ' + (racers.length === 2 ? 'driver' : 'drivers') + ' on this course.' : 'A ' + distance(race.course.metres) + ' course to the finish.')
        : (racers.length > 1 ? 'The race had ' + racers.length + ' racers.' : 'Your time is saved with this course.');
      const rows = racers.map((r, i) => '<li class="' + (r.me ? 'me' : '') + '"><span>' + (i + 1) + '</span><b>' + esc(r.name) + '</b><small>' +
        (r.done && r.time != null ? formatTime(r.time) : Math.round(100 * Math.max(0, Math.min(1, (r.along ?? 0) / race.course.metres))) + '%') + '</small></li>').join('');
      const actions = race.phase === 'ready'
        ? '<button type="button" class="again" data-race="go">' + (waiting ? 'Start anyway' : 'Start race') + '</button><button type="button" data-race="invite">Copy race invite</button><button type="button" data-race="leave">Leave race</button>'
        : '<button type="button" data-race="invite">Copy race invite</button><button type="button" class="again" data-race="again">Race again</button><button type="button" data-race="leave">Leave race</button>';
      return '<div class="race-live"><p class="race-live-title">' + esc(race.course.name) + '</p><p class="race-clock">' + head + '</p><small class="race-sub">' + sub + '</small>' +
        (rows ? '<ol class="race-standings">' + rows + '</ol>' : '') + '<div class="race-live-actions">' + actions + '</div></div>';
    })() : '';
    const list = courses.length
      ? '<div class="race-list">' + courses.map((c, i) => { const b = bestOf(bests, area, c), road = c.from && c.to && c.from !== c.to ? esc(c.from) + ' → ' + esc(c.to) : esc(c.from || c.to || ''); return '<div class="race-row"><div class="race-row-main"><strong>' + esc(c.name) + '</strong><small>' +
          (road ? road + ' · ' : '') + distance(c.metres) + (b ? ' · best ' + formatTime(b) : '') + '</small></div>' +
          '<button type="button" class="race-go" data-race="start" data-i="' + i + '">Race</button></div>'; }).join('') + '</div>'
      : '<p class="race-empty">No A to B races could be planned here. Set your own start and finish below.</p>';
    const a = own.a ? '✓' : '1', b = own.b ? '✓' : '2', ready = !!own.course;
    const note = ready ? 'Your course is ' + distance(own.course.metres) + ' by road.'
      : own.a && own.b ? 'No road route between A and B yet. Set both ends on a street, or move one closer.'
      : 'Drive to the start, open this panel and set A; drive to the finish, open it and set B. The way between them is found by road.';
    const choose = race ? '' : '<h3 class="race-head">Sprints here</h3>' + list +
      '<h3 class="race-head">Your own A to B</h3><div class="race-custom">' +
      '<button type="button" data-race="set-a" class="' + (own.a ? 'on' : '') + '">' + a + ' · Set start here</button>' +
      '<button type="button" data-race="set-b" class="' + (own.b ? 'on' : '') + '">' + b + ' · Set finish here</button>' +
      '<button type="button" class="start" data-race="custom" ' + (ready ? '' : 'disabled') + '>Start A to B</button></div>' +
      '<p class="race-custom-note">' + note + '</p>';
    root.innerHTML = '<p class="race-intro">A to B sprints on the streets around you. Pick one and the car waits on the start line. Start when you are ready, and share the invite link so friends join the same race. Their names, progress and finish come over the same link as the other drivers.</p>' +
      live + choose;
  }
  return { draw, showResult, hide };
}
