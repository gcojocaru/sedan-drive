// The City panel on the real-map page (L, or the City button), in two tabs. Deliveries: the dashboard. Map: the real
// city with the squares you own, the area you're in, the car, and the squares for sale round yours (tap one to buy it)
// and, on squares you own in a whole 2×2 block, a way to drive there (fast travel).
// cityPanel(root, { buy(tile), travel(block) }) → draw(view), view: { wallet (garage.js), level (name), toNext
// (deliveries to the next level, 0 at the top), stats (delivery-log.js logStats), log (its entries), taxiRides (player-progress.js, the last few fares), owned (areas.js
// state), region (area-tiles.js regionAround), car ({ lat, lon }), busy (a delivery under way) }. The deliveries tab
// is numbers and fixed words (no names from the map), so it is written as HTML directly; the map uses Leaflet (the
// page's global L, as the place picker does).
import { CARGO } from './delivery.js';
import { tileBounds } from './area-tiles.js';
import { forSale, ownedBlock, pricesOf } from './areas.js';

const money = n => '$' + Math.round(n).toLocaleString();
const starsOf = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';'); // (taxi destinations are street names from the map)
const clock = s => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayName = day => { const [y, m, d] = day.split('-').map(Number), w = new Date(y, m - 1, d).getDay(); return DAYS[w] + ' ' + d + ' ' + MONTHS[m - 1]; };
function when(t, now) {
  const d = new Date(t), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return new Date(now).toDateString() === d.toDateString() ? 'Today ' + hm : d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + hm;
}
// What a day earned, as text: the chart's hover line
const dayText = d => dayName(d.day) + ': ' + (d.n ? money(d.pay) + ' from ' + d.n + (d.n === 1 ? ' delivery' : ' deliveries') : 'no deliveries');

// Money per day, one thin amber bar a day (rounded at the top, on the baseline, 2 px apart); hovering, focusing or
// tapping a bar names it below. A single series: the heading names it, no legend.
function chart(days) {
  const W = 280, H = 56, gap = 2, bw = (W - gap * (days.length - 1)) / days.length, top = Math.max(1, ...days.map(d => d.pay)), r = Math.min(4, bw / 2);
  const bars = days.map((d, i) => {
    const x = i * (bw + gap), h = d.pay ? Math.max(r + 1, d.pay / top * (H - 4)) : 0, y = H - h;
    const bar = h ? `<path d="M${x},${H} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${H} Z" fill="#c47f30"/>` : '';
    return `<g class="city-bar" data-i="${i}" tabindex="0" role="img" aria-label="${dayText(d)}"><rect x="${x - gap / 2}" y="0" width="${bw + gap}" height="${H}" fill="transparent"/>${bar}</g>`;
  }).join('');
  return `<svg class="city-chart" viewBox="0 -11 ${W} ${H + 24}" role="group" aria-label="Money earned per day, the last ${days.length} days">
    <text x="0" y="-3" class="city-axis">${money(top)}</text><line x1="0" x2="${W}" y1="0" y2="0" class="city-grid"/>
    ${bars}<line x1="0" x2="${W}" y1="${H}" y2="${H}" class="city-base"/>
    <text x="0" y="${H + 10}" class="city-axis">${dayName(days[0].day)}</text><text x="${W}" y="${H + 10}" class="city-axis" text-anchor="end">Today</text></svg>`;
}

export function cityPanel(root, { buy = () => {}, travel = () => {} } = {}) {
  root.innerHTML = `<div class="city-tabs" role="tablist"><button type="button" role="tab" data-tab="deliveries" aria-selected="true">Deliveries</button><button type="button" role="tab" data-tab="map" aria-selected="false">Map</button></div>
    <div class="city-pane" data-pane="deliveries" role="tabpanel"></div>
    <div class="city-pane" data-pane="map" role="tabpanel" hidden><div class="city-map"></div>
      <ul class="city-legend"><li><i class="own"></i>Yours</li><li><i class="sale"></i>For sale (tap to buy)</li><li><i class="here"></i>The area you're in</li><li><i class="car"></i>You</li></ul></div>`;
  const deliveries = root.querySelector('[data-pane=deliveries]'), mapPane = root.querySelector('[data-pane=map]');
  let days = [], view = null, map = null, layer = null;
  const show = el => { const i = el?.closest?.('.city-bar')?.dataset.i, line = root.querySelector('.city-hover'); if (i !== undefined && line) line.textContent = dayText(days[i]); };
  for (const type of ['pointerover', 'focusin', 'click']) deliveries.addEventListener(type, e => show(e.target));
  const tab = name => {
    for (const b of root.querySelectorAll('[role=tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
    deliveries.hidden = name !== 'deliveries'; mapPane.hidden = name !== 'map';
    root.closest('dialog')?.classList.toggle('wide', name === 'map'); // (the map gets more room)
    if (name === 'map') drawMap();
  };
  root.querySelector('.city-tabs').addEventListener('click', e => { const t = e.target.closest('[role=tab]'); if (t) tab(t.dataset.tab); });
  const box = t => { const b = tileBounds(t); return [[b.s, b.w], [b.n, b.e]]; };
  const button = (text, on, enabled = true) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.disabled = !enabled; b.onclick = on; return b; };
  const card = (title, line, action) => { const d = document.createElement('div'); d.className = 'city-pop'; const h = document.createElement('strong'); h.textContent = title; const p = document.createElement('p'); p.textContent = line; d.append(h, p); if (action) d.append(action); return d; };
  function drawMap() { // (the map is made the first time its tab is shown: Leaflet needs to see its size)
    if (!view || typeof L === 'undefined' || !mapPane.clientWidth) return; // (the dialog closed: drawing now would place every square at no size)
    const { owned, region, car, wallet, busy } = view;
    if (!map) { map = L.map(mapPane.querySelector('.city-map'), { zoomControl: true, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map); }
    map.invalidateSize(); layer?.remove(); layer = L.layerGroup().addTo(map);
    const [price, after] = pricesOf(owned, 2), away = busy ? ' Your delivery ends if you go.' : '';
    for (const s of owned.squares) {
      const [x, y] = s.split('/').map(Number), block = ownedBlock(owned, { x, y });
      const r = L.rectangle(box({ x, y }), { color: '#4fb286', weight: 1, fillColor: '#4fb286', fillOpacity: 0.28 }).addTo(layer);
      r.bindPopup(() => card('Yours', block ? 'Drive here: the game builds this part of the city round you.' + away : 'Own the squares next to it too, to make a 2×2 block you can drive in.',
        block && button('Drive here', () => { map.closePopup(); travel(block); })));
    }
    for (const t of forSale(owned)) {
      const r = L.rectangle(box(t), { color: '#e2a14c', weight: 1.5, dashArray: '5 4', fillColor: '#e2a14c', fillOpacity: 0.06 }).addTo(layer);
      r.bindTooltip('$' + price + ' · the next square', { direction: 'center', className: 'city-price', permanent: false });
      r.bindPopup(() => card('For sale: $' + price, 'The next square you buy costs $' + price + ', the one after $' + after + ': each is 15% dearer, at the edge of an area too (opening a new area usually takes two). ' +
        (wallet.cash >= price ? 'You have $' + wallet.cash + '.' : 'You have $' + wallet.cash + ': $' + (price - wallet.cash) + ' more from deliveries.'),
        button('Buy for $' + price, () => { map.closePopup(); buy(t, price); }, wallet.cash >= price)));
    }
    if (region.tiles) { const [a, , , d] = region.tiles.map(tileBounds); L.rectangle([[d.s, a.w], [a.n, d.e]], { color: '#ffffff', weight: 2, dashArray: '6 5', fill: false, interactive: false }).addTo(layer); }
    if (car) L.circleMarker([car.lat, car.lon], { radius: 7, color: '#fff', weight: 3, fillColor: '#c8102e', fillOpacity: 1, interactive: false }).addTo(layer);
    if (!map._centred) { map.setView(car ? [car.lat, car.lon] : [region.lat, region.lon], 14); map._centred = true; }
  }
  return {
    draw(v) {
      view = v; const { wallet, level, toNext, owned, stats, log } = v;
      days = stats.days; const now = Date.now(), recent = log.slice(-20).reverse(), rides = (v.taxiRides || []).slice().reverse(), combo = v.bestCombo ? `<div><dt>Best combo here</dt><dd>${v.bestCombo.toLocaleString()}</dd></div>` : '';
      deliveries.innerHTML = `
        <div class="city-tiles">
          <div><span>Cash</span><strong>${money(wallet.cash)}</strong></div>
          <div><span>Earned</span><strong>${money(wallet.earned)}</strong></div>
          <div><span>Deliveries</span><strong>${wallet.jobs.toLocaleString()}</strong></div>
          <div><span>Squares of map</span><strong>${owned.squares.length}</strong></div>
        </div>
        <p class="city-level">${level}${toNext ? ' · ' + toNext + (toNext === 1 ? ' delivery' : ' deliveries') + ' to the next level' : ' · the top level'}</p>
        <h3>Earned per day</h3>${chart(days)}<p class="city-hover" aria-live="polite">${dayText(days.at(-1))}</p>
        <h3>Record</h3>
        ${stats.n ? `<dl class="city-record">
          <div><dt>On time</dt><dd>${Math.round(stats.onTime * 100)}%</dd></div>
          <div><dt>Average</dt><dd>${stats.stars.toFixed(1)} ★</dd></div>
          <div><dt>Best pay</dt><dd>${money(stats.bestPay)}</dd></div>
          <div><dt>Longest round</dt><dd>${(stats.longest / 1000).toFixed(1)} km</dd></div>
          <div><dt>3-star streak</dt><dd>${stats.streak}</dd></div>${combo}</dl>` : (combo ? `<dl class="city-record">${combo}</dl>` : '') + '<p class="city-empty">Your deliveries will show here. Press J to start one.</p>'}
        ${recent.length ? `<h3>Last deliveries</h3><table class="city-log"><thead><tr><th>When</th><th>Load</th><th>Time</th><th>Stars</th><th>Pay</th></tr></thead><tbody>${recent.map(e =>
          `<tr><td>${when(e.t, now)}</td><td>${e.drops > 1 ? e.drops + ' ' + (CARGO[e.kind] || CARGO.parcel).many : (CARGO[e.kind] || CARGO.parcel).one}</td><td class="${e.taken <= e.allowed ? '' : 'late'}">${clock(e.taken)} / ${clock(e.allowed)}</td><td aria-label="${e.stars} stars">${starsOf(e.stars)}</td><td>${money(e.pay)}</td></tr>`).join('')}</tbody></table>` : ''}
        ${rides.length ? `<h3>Last taxi rides</h3><table class="city-log"><thead><tr><th>To</th><th>Satisfaction</th><th>Fare</th><th>Tip</th></tr></thead><tbody>${rides.map(r =>
          `<tr><td>${esc(r.to || 'Unnamed street')}</td><td>${r.satisfaction}%</td><td>${money(r.base)}</td><td>${money(r.tip)}</td></tr>`).join('')}</tbody></table>` : ''}`;
      if (!mapPane.hidden) drawMap();
    }
  };
}
