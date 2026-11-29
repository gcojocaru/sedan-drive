// The City panel on the real-map page (L, or the City button): the delivery dashboard. cityPanel(root) → draw(view),
// view: { wallet (garage.js), level (name), toNext (deliveries to the next level, 0 at the top), squares (owned),
// stats (delivery-log.js logStats), log (its entries) }. Everything shown is numbers and fixed words (no names from
// the map), so it is written as HTML directly.
import { CARGO } from './delivery.js';

const money = n => '$' + Math.round(n).toLocaleString();
const starsOf = n => '★'.repeat(n) + '☆'.repeat(3 - n);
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

export function cityPanel(root) {
  let days = [];
  const show = el => { const i = el?.closest?.('.city-bar')?.dataset.i, line = root.querySelector('.city-hover'); if (i !== undefined && line) line.textContent = dayText(days[i]); };
  for (const type of ['pointerover', 'focusin', 'click']) root.addEventListener(type, e => show(e.target));
  return {
    draw({ wallet, level, toNext, squares, stats, log }) {
      days = stats.days; const now = Date.now(), recent = log.slice(-20).reverse();
      root.innerHTML = `
        <div class="city-tiles">
          <div><span>Cash</span><strong>${money(wallet.cash)}</strong></div>
          <div><span>Earned</span><strong>${money(wallet.earned)}</strong></div>
          <div><span>Deliveries</span><strong>${wallet.jobs.toLocaleString()}</strong></div>
          <div><span>Squares of map</span><strong>${squares}</strong></div>
        </div>
        <p class="city-level">${level}${toNext ? ' · ' + toNext + (toNext === 1 ? ' delivery' : ' deliveries') + ' to the next level' : ' · the top level'}</p>
        <h3>Earned per day</h3>${chart(days)}<p class="city-hover" aria-live="polite">${dayText(days.at(-1))}</p>
        <h3>Record</h3>
        ${stats.n ? `<dl class="city-record">
          <div><dt>On time</dt><dd>${Math.round(stats.onTime * 100)}%</dd></div>
          <div><dt>Average</dt><dd>${stats.stars.toFixed(1)} ★</dd></div>
          <div><dt>Best pay</dt><dd>${money(stats.bestPay)}</dd></div>
          <div><dt>Longest round</dt><dd>${(stats.longest / 1000).toFixed(1)} km</dd></div>
          <div><dt>3-star streak</dt><dd>${stats.streak}</dd></div></dl>` : '<p class="city-empty">Your deliveries will show here. Press J to start one.</p>'}
        ${recent.length ? `<h3>Last deliveries</h3><table class="city-log"><thead><tr><th>When</th><th>Load</th><th>Time</th><th>Stars</th><th>Pay</th></tr></thead><tbody>${recent.map(e =>
          `<tr><td>${when(e.t, now)}</td><td>${e.drops > 1 ? e.drops + ' ' + (CARGO[e.kind] || CARGO.parcel).many : (CARGO[e.kind] || CARGO.parcel).one}</td><td class="${e.taken <= e.allowed ? '' : 'late'}">${clock(e.taken)} / ${clock(e.allowed)}</td><td aria-label="${e.stars} stars">${starsOf(e.stars)}</td><td>${money(e.pay)}</td></tr>`).join('')}</tbody></table>` : ''}`;
    }
  };
}
