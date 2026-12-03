// The Races panel on the real-map page (F, or the Race button), and the small card that celebrates a finish. It lists
// the area's shared A→B sprints with their best times, the start line and the nearby drivers racing the same
// course, and a custom A→B course set with the car. The words live here; the driving and the 3D markers are in
// drive-map.js and race-hud.js.
import { carOf, ratedKmh } from './car-catalog.js';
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
.race-standings li > span{flex:none;width:18px;color:#88a5a0;font-variant-numeric:tabular-nums}
.race-standings li b{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.race-standings li small{flex:none;color:#a9bab6;font-variant-numeric:tabular-nums}
.race-grid-car{display:block;white-space:normal;font-size:12px;font-weight:400;color:#c2d2ce}
.race-grid-gap{margin:9px 0 0;color:#ffcf87;font-size:13px;font-weight:600}
.race-live-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:11px}
.race-live-actions button{min-height:36px;padding:7px 13px;border-radius:8px;border:1px solid #516365;background:#293739;color:#eff3ef;font-size:13px;font-weight:600}
.race-live-actions button:hover{background:#364748;border-color:#68e6d3}
.race-live-actions button.again{background:#ffbd66;border-color:#ffd79c;color:#211c14}
.race-result{position:fixed;left:50%;top:12%;transform:translateX(-50%);z-index:9;min-width:240px;max-width:calc(100vw - 32px);box-sizing:border-box;padding:14px 24px 16px;border-radius:12px;background:#13262bf0;border-top:4px solid #ffbd66;color:#eff3ef;box-shadow:0 4px 18px rgba(0,0,0,.5);pointer-events:none;text-align:center;font:500 15px/1.4 "Helvetica Neue",Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums}
.race-result[hidden]{display:none}
.race-result h2{margin:0 0 4px;font-size:16px;font-weight:600;color:#ffe2ad}
.race-result-time{font-size:40px;font-weight:700;color:#ffbd66;line-height:1.15}
.race-result small{display:block;margin-top:5px;color:#a6efdf;font-size:12.5px}
.race-splits{width:100%;margin:10px 0 0;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;text-align:right}
.race-splits th,.race-splits td{padding:3px 0 3px 10px;white-space:nowrap}
.race-splits th:first-child{text-align:left;padding-left:0}
.race-splits thead{color:#a9bab6;border-bottom:1px solid #506164}
.race-splits .gain{color:#a6efdf}.race-splits .loss{color:#ffcf87}
.race-up:not(.touch-ui) .toasts{top:62%}
@media (orientation:portrait){.race-up.touch-ui .toasts{top:60%}}
@media (prefers-reduced-motion:reduce){.race-result{animation:none}}
.touch-ui #race{width:calc(100% - 24px)}
`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const distance = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km';

function splitTable(rows) {
  if (!rows?.length) return '';
  const compare = rows.some(row => row.gap != null);
  const body = rows.map(({ label, time, gap }) => {
    const tenths = Math.round(Math.abs(gap) * 10);
    let delta = '';
    if (compare) {
      if (gap == null) delta = '<td>—</td>';
      else if (!tenths) delta = '<td>Even</td>';
      else delta = gap < 0 ? '<td class="gain">' + (tenths / 10).toFixed(1) + ' s faster</td>'
        : '<td class="loss">' + (tenths / 10).toFixed(1) + ' s slower</td>';
    }
    return '<tr><th scope="row">' + esc(label) + '</th><td>' + formatTime(time) + '</td>' + delta + '</tr>';
  }).join('');
  return '<table class="race-splits" aria-label="Solo race splits"><thead><tr><th>Split</th><th>Your time</th>' +
    (compare ? '<th>vs ghost</th>' : '') + '</tr></thead><tbody>' + body + '</tbody></table>';
}

// root is the panel's body. start(i), custom(), setStart(), setFinish(), leave(), again() are called by its buttons.
// draw(view): courses, bests and area (race.js), race (the live one, or null), racers (standings, race.js) and custom
// ({ a, b, course }). showResult({ time, best, improved, rank, total }) is the card after a finish.
export function racePanel(root, { start = () => {}, custom = () => {}, setStart = () => {}, setFinish = () => {}, leave = () => {}, again = () => {}, go = () => {}, host = () => {}, solo = () => {}, invite = () => {} } = {}) {
  document.head.appendChild(document.createElement('style')).textContent = CSS;
  let card = null, hideTimer = 0, drawn = '';
  function hide() { clearTimeout(hideTimer); if (card) card.hidden = true; document.documentElement.classList.remove('race-up'); }
  function showResult({ time, best, improved = false, rank = 0, total = 0, splits } = {}) {
    if (!card) {
      card = document.body.appendChild(document.createElement('div')); card.className = 'race-result'; card.setAttribute('role', 'status'); card.setAttribute('aria-live', 'polite');
    }
    const place = rank && total > 1 ? 'P' + rank + ' of ' + total + ' · ' : '';
    card.innerHTML = '<h2>Race finished</h2><div class="race-result-time">' + formatTime(time) + '</div><small>' + place + (improved ? 'New best!' : 'Best ' + formatTime(best)) + '</small>' + splitTable(splits);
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
    else if (act === 'host') host();
    else if (act === 'solo') solo();
    else if (act === 'invite') invite();
  });
  function draw({ courses = [], bests = {}, area = '', race = null, racers = [], custom: own = {} } = {}) {
    const sig = JSON.stringify([courses.map(c => [c.name, c.metres]), area, bests[area], race && [race.course.name, race.phase, race.shared, race.isHost, race.canHost, race.pending, Math.ceil(race.remaining ?? 0), Math.ceil(race.time ?? 0), race.result?.time, race.splits],
      racers.map(r => [r.name, r.id, r.me, r.done, r.left, r.ready, r.time, r.slot, r.carId, r.engineBonus, r.along === null ? null : Math.round(r.along ?? 0)]), own.a && [own.a.x, own.a.z], own.b && [own.b.x, own.b.z], own.course?.metres]);
    if (sig === drawn) return;
    drawn = sig;
    const live = race ? (() => {
      const voted = racers.find(r => r.me)?.ready;
      const head = race.phase === 'ready' ? 'Ready'
        : race.phase === 'countdown' ? 'Start in ' + Math.max(1, Math.ceil(race.remaining ?? 0))
        : race.phase === 'racing' ? formatTime(race.time ?? 0)
        : 'Finished · ' + formatTime(race.result?.time ?? 0);
      let sub;
      if (race.pending) sub = 'Connecting to the heat…';
      else if (race.phase === 'ready' && race.shared) sub = race.isHost ? 'Invite friends, then start when everyone is on the grid.' : 'Waiting for the host to start.';
      else if (race.phase === 'ready') sub = race.canHost ? 'Drive solo or host a race for friends.' : 'Solo race. Shared races need a connection to the race server.';
      else if (race.phase === 'countdown') sub = 'The car is held until GO.';
      else if (race.phase === 'finished' && race.shared) sub = voted ? 'Waiting for the other drivers to rematch.' : 'Ready up to race this group again.';
      else if (race.phase === 'finished') sub = 'Your time is saved for this course.';
      else sub = 'Course length · ' + distance(race.course.metres);
      const grid = race.phase === 'ready';
      let comparison = '';
      if (grid && race.shared) {
        const field = racers.filter(r => !r.left), me = field.find(r => r.me);
        if (field.length > 1 && me?.carId && field.every(r => r.carId)) {
          const rivalTop = Math.max(...field.filter(r => !r.me).map(r => ratedKmh(r.carId)));
          const gap = ratedKmh(me.carId) - rivalTop;
          comparison = gap === 0 ? 'You share the highest rated top speed.'
            : gap > 0 ? 'Your top speed is ' + gap + ' km/h above the next car.'
            : 'Your top speed is ' + Math.abs(gap) + ' km/h below the fastest car.';
        }
      }
      const rows = racers.map((r, i) => {
        let status = r.along == null ? 'Out of view' : Math.round(100 * Math.max(0, Math.min(1, r.along / race.course.metres))) + '%';
        if (r.done) status = formatTime(r.time) + (r.ready ? ' · Rematch ready' : '');
        else if (r.left) status = 'Left race';
        else if (grid) status = r.carId ? ratedKmh(r.carId) + ' km/h' : 'Car unknown';
        const car = grid && !r.left && r.carId ? '<span class="race-grid-car">' + esc(carOf(r.carId).name) +
          (r.me && r.engineBonus ? ' · +' + r.engineBonus + '% engine power' : '') + '</span>' : '';
        const position = grid && Number.isInteger(r.slot) ? r.slot + 1 : i + 1;
        return '<li class="' + (r.me ? 'me' : '') + '"><span>' + position + '</span><b>' + esc(r.name) + car + '</b><small>' + status + '</small></li>';
      }).join('');
      const button = (action, label, primary = false) => '<button type="button" data-race="' + action + '"' + (primary ? ' class="again"' : '') + '>' + label + '</button>';
      let actions = '';
      if (race.pending) actions += button('solo', 'Drive solo');
      else if (race.phase === 'ready') {
        if (!race.shared || race.isHost) actions += button('go', race.shared ? 'Start race' : 'Start solo', true);
        if (race.shared) actions += button('invite', 'Copy race invite');
        else if (race.canHost) actions += button('host', 'Host shared race');
      } else if (race.phase === 'finished') {
        if (!race.shared || !voted) actions += button('again', race.shared ? 'Ready for rematch' : 'Race again', true);
      }
      actions += button('leave', 'Leave race');
      return '<div class="race-live"><p class="race-live-title">' + esc(race.course.name) + '</p><p class="race-clock">' + head + '</p><small class="race-sub">' + sub + '</small>' +
        (race.phase === 'finished' && !race.shared ? splitTable(race.splits) : '') +
        (grid && rows ? '<h3 class="race-head">Grid · rated top speeds</h3>' : '') +
        (comparison ? '<p class="race-grid-gap">' + comparison + '</p>' : '') +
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
    root.innerHTML = '<p class="race-intro">Pick a street sprint or set your own start and finish.</p>' +
      live + choose;
  }
  return { draw, showResult, hide };
}
