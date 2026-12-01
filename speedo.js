// The speedometer on both drive pages: a round dial at the bottom left on a desktop, a compact pill when the touch
// controls are up (or on a narrow screen). Two looks: the modern LED arc (teal through amber to red, the lit share
// following the speed) and a retro analogue dial (cream face, chrome ring, red needle). Both show the digital speed and
// gear. Creates its own element and CSS; the look is kept in storage and changed from the real-map page's Settings.
import { kmhOf, gearOf } from './drive-core.js';
import { stored, keep } from './storage.js';

// Speed → how far round the dial, 0 at rest and 1 at the dial's top speed. Exported for the tests.
export const MAX_KMH = 200, SEGMENTS = 27, SWEEP = 270, START = 135;
export function gaugeAt(kmh, max = MAX_KMH) {
  const pct = Math.max(0, Math.min(1, Math.abs(kmh) / max));
  return { pct, angle: pct * SWEEP, lit: pct * SEGMENTS };
}

export const SPEEDO_KEY = 'sedan-speedo-style-v1';
export const speedoStyle = v => v === 'retro' ? 'retro' : 'modern'; // anything unknown is the modern dial

const NS = 'http://www.w3.org/2000/svg';
const attr = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); return e; };
const node = (tag, a, parent) => { const e = attr(document.createElementNS(NS, tag), a); parent?.appendChild(e); return e; };
const polar = (a, r) => { const q = a * Math.PI / 180; return [60 + r * Math.cos(q), 60 + r * Math.sin(q)]; };
const arc = (a, b, r = 47, large = 0) => { const [x1, y1] = polar(a, r), [x2, y2] = polar(b, r); return 'M' + x1 + ' ' + y1 + 'A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x2 + ' ' + y2; };
const mix = (a, b, t) => {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = p(a), [r2, g2, b2] = p(b), k = Math.max(0, Math.min(1, t));
  return 'rgb(' + Math.round(r1 + (r2 - r1) * k) + ',' + Math.round(g1 + (g2 - g1) * k) + ',' + Math.round(b1 + (b2 - b1) * k) + ')';
};
// Teal low down, amber in the middle, red past 160 km/h
const SEG_COLOUR = Array.from({ length: SEGMENTS }, (_, i) => {
  const t = i / (SEGMENTS - 1);
  return t <= 0.62 ? mix('#68e6d3', '#ffbd66', t / 0.62) : mix('#ffbd66', '#ff5a45', (t - 0.62) / 0.38);
});

const CSS = `
.speedo{position:fixed;left:20px;bottom:18px;width:clamp(154px,16.5vw,204px);aspect-ratio:1;z-index:8;pointer-events:none;box-sizing:border-box;border-radius:50%;color:#eff6f4;font:600 16px "Helvetica Neue",Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums;background:radial-gradient(circle at 50% 40%,#1b3034e8,#081114d9 78%);box-shadow:0 12px 32px #0007,inset 0 0 0 1px #ffffff24,inset 0 0 30px #0008;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.speedo svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.speedo .sp-track{fill:none;stroke:#21383c;stroke-width:8;stroke-linecap:round}
.speedo .sp-seg{fill:none;stroke-width:8;stroke-linecap:round;transition:opacity .12s linear}
.speedo .sp-dot{filter:drop-shadow(0 0 4px #68e6d3)}
.speedo.hot .sp-dot{filter:drop-shadow(0 0 5px #ffbd66)}
.speedo .sp-read{position:absolute;left:50%;top:51%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:1px;line-height:1;text-align:center}
.speedo .sp-read b{font-size:clamp(34px,4.1vw,48px);font-weight:650;letter-spacing:-.045em;color:#f5fcfa;text-shadow:0 0 16px #68e6d359}
.speedo .sp-read i{font-style:normal;font-size:10px;font-weight:600;letter-spacing:.15em;text-transform:uppercase;opacity:.58}
.speedo .sp-gear{position:absolute;left:50%;bottom:16%;transform:translateX(-50%);min-width:24px;padding:1px 5px;border-radius:5px;border:1px solid #ffbd6699;background:#ffbd661a;color:#ffbd66;font-size:13px;font-weight:700;text-align:center}
.speedo.hot .sp-read b{color:#ffe1b0;text-shadow:0 0 22px #ff7a4566}
.speedo.hot .sp-gear{border-color:#ff8a6b;color:#ffc1ad;background:#ff5a4514}
/* the retro face: a cream analogue dial with chrome, black ticks and a red needle */
.speedo .sp-retro{display:none;filter:drop-shadow(0 1px 1px #0002)}
.speedo.retro{background:radial-gradient(circle at 50% 36%,#faf2e1,#ecdfc5 58%,#cdb992);box-shadow:0 12px 32px #0008,inset 0 0 0 3px #241f18,inset 0 0 0 6px #cdbb98,inset 0 14px 24px #fff9,inset 0 -12px 26px #a98f6238}
.speedo.retro .sp-modern{display:none}
.speedo.retro .sp-retro{display:block}
.speedo.retro .sp-read{top:auto;bottom:17%;transform:translateX(-50%);gap:0}
.speedo.retro .sp-read b{font-size:clamp(22px,2.7vw,29px);font-weight:700;letter-spacing:-.02em;color:#241d15;text-shadow:none}
.speedo.retro .sp-read i{font-size:7.5px;letter-spacing:.16em;color:#675942;opacity:.85}
.speedo.retro .sp-gear{top:auto;bottom:4.5%;min-width:20px;padding:1px 6px;border-radius:3px;border-color:#ad986e;background:#f1e6cf;color:#6b4f21;font-size:10.5px;letter-spacing:.06em}
.speedo.retro.hot .sp-read b{color:#a4291d;text-shadow:none}
.speedo.retro.hot .sp-gear{border-color:#b7533f;background:#f3e0d2;color:#8d2a1b}
@media (max-width:680px), (pointer:coarse){
  .speedo{left:14px;bottom:14px;width:auto;min-width:112px;height:46px;aspect-ratio:auto;border-radius:23px;display:flex;align-items:center;gap:6px;padding:0 12px}
  .speedo svg{display:none}
  .speedo .sp-read{position:static;transform:none;flex-direction:row;align-items:baseline;gap:4px}
  .speedo .sp-read b{font-size:25px}
  .speedo .sp-read i{font-size:8px}
  .speedo .sp-gear{position:static;transform:none;margin-left:auto;font-size:11px;min-width:18px}
}
html.touch-ui .speedo{left:50%;right:auto;top:10px;bottom:auto;transform:translateX(-50%);width:auto;min-width:112px;height:46px;aspect-ratio:auto;border-radius:23px;display:flex;align-items:center;gap:6px;padding:0 12px}
html.touch-ui .speedo svg{display:none}
html.touch-ui .speedo .sp-read{position:static;transform:none;flex-direction:row;align-items:baseline;gap:4px}
html.touch-ui .speedo .sp-read b{font-size:25px}
html.touch-ui .speedo .sp-read i{font-size:8px}
html.touch-ui .speedo .sp-gear{position:static;transform:none;margin-left:auto;font-size:11px;min-width:18px}
/* the retro pill on touch: an amber LCD instead of the cream dial */
@media (max-width:680px), (pointer:coarse){
  .speedo.retro{background:radial-gradient(circle at 50% 30%,#332611,#120d08 78%);border:1px solid #8f6a2d;box-shadow:0 10px 26px #0007,inset 0 0 18px #ffb34722}
  .speedo.retro .sp-read{top:auto;bottom:auto;transform:none;gap:4px}
  .speedo.retro .sp-gear{position:static;top:auto;bottom:auto;transform:none}
  .speedo.retro .sp-read b{font-size:26px;color:#ffd27d;text-shadow:0 0 12px #ffb34788}
  .speedo.retro .sp-read i{color:#c9a45e;opacity:.9}
  .speedo.retro .sp-gear{background:#ffbd661a;border-color:#c08c3b;color:#ffd27d}
  .speedo.retro.hot .sp-read b{color:#ff9a6a;text-shadow:0 0 12px #ff7a4588}
}
html.touch-ui .speedo.retro{background:radial-gradient(circle at 50% 30%,#332611,#120d08 78%);border:1px solid #8f6a2d;box-shadow:0 10px 26px #0007,inset 0 0 18px #ffb34722}
html.touch-ui .speedo.retro .sp-read b{font-size:26px;color:#ffd27d;text-shadow:0 0 12px #ffb34788}
html.touch-ui .speedo.retro .sp-read i{color:#c9a45e;opacity:.9}
html.touch-ui .speedo.retro .sp-read{position:static;top:auto;bottom:auto;transform:none;flex-direction:row;align-items:baseline;gap:4px}
html.touch-ui .speedo.retro .sp-gear{position:static;top:auto;bottom:auto;transform:none;margin-left:auto;background:#ffbd661a;border-color:#c08c3b;color:#ffd27d}
html.touch-ui .speedo.retro.hot .sp-read b{color:#ff9a6a;text-shadow:0 0 12px #ff7a4588}
/* a phone's top row is shared with the place panel: sit over the minimap, left of it on a driving page */
@media (max-width:900px){
  html.touch-ui .speedo{left:14px;right:auto;top:10px;bottom:auto;transform:none}
}
@media (prefers-reduced-motion:reduce){.speedo .sp-seg{transition:none}}`;

export function speedometer() {
  if (!document.getElementById('speedo-style')) {
    const style = document.head.appendChild(document.createElement('style'));
    style.id = 'speedo-style'; style.textContent = CSS;
  }
  const root = document.body.appendChild(document.createElement('div'));
  root.className = 'speedo'; root.setAttribute('role', 'meter'); root.setAttribute('aria-label', 'Speed');
  root.setAttribute('aria-valuemin', '0'); root.setAttribute('aria-valuemax', String(MAX_KMH)); root.setAttribute('aria-valuenow', '0');
  const svg = node('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' }, root);
  const defs = node('defs', {}, svg), glow = node('radialGradient', { id: 'sp-dot-glow', cx: '.5', cy: '.5', r: '.5' }, defs);
  node('stop', { offset: '.2', 'stop-color': '#68e6d3', 'stop-opacity': '.8' }, glow);
  node('stop', { offset: '1', 'stop-color': '#68e6d3', 'stop-opacity': '0' }, glow);
  // modern: the lit LED arc
  const modern = node('g', { class: 'sp-modern' }, svg);
  node('path', { class: 'sp-track', d: arc(START, START + SWEEP, 47, 1) }, modern);
  const segs = SEG_COLOUR.map((colour, i) => node('path', { class: 'sp-seg', d: arc(START + i * SWEEP / SEGMENTS, START + (i + 1) * SWEEP / SEGMENTS), stroke: colour, opacity: '.12' }, modern));
  // The tick marks: every 20 km/h, longer every 40, red past 160.
  for (let i = 0; i <= 10; i++) {
    const a = START + i * SWEEP / 10, [x1, y1] = polar(a, i % 2 ? 39 : 37), [x2, y2] = polar(a, 43);
    node('line', { x1, y1, x2, y2, stroke: i >= 8 ? '#ff8a6b' : '#8ba4a3', 'stroke-width': i % 2 ? '.7' : '1.1', 'stroke-linecap': 'round', opacity: i % 2 ? '.45' : '.7' }, modern);
  }
  const dot = node('g', {}, modern), [dx, dy] = polar(START, 47);
  node('circle', { cx: dx, cy: dy, r: 10, fill: 'url(#sp-dot-glow)' }, dot);
  node('circle', { class: 'sp-dot', cx: dx, cy: dy, r: 2.9, fill: '#fff' }, dot);
  // retro: cream face, black ticks and numbers round the rim, a red needle
  const retro = node('g', { class: 'sp-retro' }, svg);
  node('circle', { cx: 60, cy: 60, r: 56.5, fill: 'none', stroke: '#2a241c', 'stroke-width': '4.5' }, retro);
  node('circle', { cx: 60, cy: 60, r: 53.6, fill: 'none', stroke: '#bfae8b', 'stroke-width': '.8' }, retro);
  for (let i = 0; i <= 20; i++) {
    const a = START + i * SWEEP / 20, major = i % 2 === 0, [x1, y1] = polar(a, major ? 37 : 38.5), [x2, y2] = polar(a, 43);
    node('line', { x1, y1, x2, y2, stroke: i >= 16 ? '#9c2c1d' : '#3a3025', 'stroke-width': major ? 1.35 : '.65', 'stroke-linecap': 'round', opacity: major ? '.95' : '.6' }, retro);
  }
  for (let i = 0; i <= 20; i += 4) {
    const [x, y] = polar(START + i * SWEEP / 20, 30.5), t = node('text', { x, y, fill: '#493c2c', 'font-size': '6.4', 'font-weight': '700', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, retro);
    t.textContent = i * 10;
  }
  const needle = node('g', { class: 'sp-needle', transform: 'rotate(0 60 60)' }, retro);
  const [tx, ty] = polar(START, 36), [bx, by] = polar(START + 180, 7);
  node('line', { x1: bx, y1: by, x2: tx, y2: ty, stroke: '#c03325', 'stroke-width': '2.4', 'stroke-linecap': 'round' }, needle);
  node('line', { x1: bx, y1: by, x2: tx, y2: ty, stroke: '#e05a45', 'stroke-width': '.8', 'stroke-linecap': 'round', opacity: '.8' }, needle);
  node('circle', { cx: 60, cy: 60, r: '3.6', fill: '#2b241c' }, needle);
  node('circle', { cx: 60, cy: 60, r: '1.3', fill: '#e8dcc4' }, needle);
  const read = root.appendChild(document.createElement('div')); read.className = 'sp-read'; read.setAttribute('aria-hidden', 'true');
  const num = read.appendChild(document.createElement('b')); num.textContent = '0';
  const unit = read.appendChild(document.createElement('i')); unit.textContent = 'km/h';
  const gear = root.appendChild(document.createElement('div')); gear.className = 'sp-gear'; gear.textContent = 'N'; gear.setAttribute('aria-hidden', 'true');
  let look = speedoStyle(stored(SPEEDO_KEY)), lastKmh = -1, lastGear = '', lit = -1, hot = false, ariaAt = 0;
  const paint = () => { root.classList.toggle('retro', look === 'retro'); root.dataset.style = look; };
  paint();
  return {
    el: root,
    get style() { return look; },
    setStyle(v) { look = speedoStyle(v); keep(SPEEDO_KEY, look); paint(); },
    update(st, s) {
      const kmh = kmhOf(st), g = gearOf(st, s), raw = Math.abs(st.v) * 3.6, { pct, angle } = gaugeAt(raw);
      if (g !== lastGear) { lastGear = g; gear.textContent = g; }
      if (kmh !== lastKmh) { lastKmh = kmh; num.textContent = String(kmh); }
      const l = pct * SEGMENTS;
      if (Math.abs(l - lit) > 0.02) {
        lit = l;
        for (let i = 0; i < segs.length; i++) segs[i].setAttribute('opacity', String(0.12 + 0.88 * Math.max(0, Math.min(1, l - i))));
        dot.setAttribute('transform', 'rotate(' + angle + ' 60 60)');
        needle.setAttribute('transform', 'rotate(' + angle + ' 60 60)');
      }
      const h = raw >= 130;
      if (h !== hot) { hot = h; root.classList.toggle('hot', h); }
      const now = performance.now();
      if (now - ariaAt > 500) { ariaAt = now; root.setAttribute('aria-valuenow', String(kmh)); }
    }
  };
}
