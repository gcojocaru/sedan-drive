// The skill layer on screen (real-map page): comboHud() runs skill.js's tracker each frame and draws the combo strip
// (the trick, the points and multiplier, and a bar that drains while it waits for the next trick: above the speedometer,
// under the speed pill with the touch controls on). A combo ends in a toast (banked: the pay, which `bank(pay)` saves;
// lost: why), so the strip itself stays out of the screen reader's way. The best combo per area is kept in
// sedan-skill-best-v1. Creates its own elements and CSS.
import { comboTracker } from './skill.js';
import { stored, keep } from './storage.js';

const LS_BEST = 'sedan-skill-best-v1'; // { [area]: points }
const CSS = `
.combo{position:fixed;left:20px;bottom:calc(30px + clamp(154px,16.5vw,204px));width:clamp(154px,16.5vw,204px);z-index:8;pointer-events:none;box-sizing:border-box;padding:7px 12px 9px;border-radius:12px;background:#13262bf0;box-shadow:0 8px 22px #0006,inset 0 0 0 1px #ffffff1f;color:#eff6f4;font:600 13px "Helvetica Neue",Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums;text-align:center;text-shadow:0 1px 2px #000}
.combo[hidden]{display:none}
.combo .cb-trick{display:block;min-height:15px;font-size:11px;letter-spacing:.14em;color:#68e6d3}
.combo .cb-score{display:block;font-size:22px;font-weight:700;letter-spacing:-.02em}
.combo .cb-score i{font-style:normal;font-size:15px;color:#ffbd66;margin-left:6px}
.combo .cb-bar{display:block;height:3px;margin-top:5px;border-radius:2px;background:#21383c;overflow:hidden}
.combo .cb-bar b{display:block;height:100%;background:#ffbd66;transform-origin:left}
@media (max-width:680px), (pointer:coarse){.combo{left:14px;bottom:70px;width:auto;min-width:130px}}
html.touch-ui .combo{left:50%;bottom:auto;top:64px;transform:translateX(-50%);width:auto;min-width:130px}
@media (max-width:900px){html.touch-ui .combo{left:14px;transform:none}}
html.photo .combo,html.parked-mode .combo{display:none}`;

export function comboStrip() {
  document.head.appendChild(document.createElement('style')).textContent = CSS;
  const el = document.body.appendChild(document.createElement('div'));
  el.className = 'combo'; el.hidden = true; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<span class="cb-trick"></span><span class="cb-score"><span></span><i></i></span><span class="cb-bar"><b></b></span>';
  const [trick, score, mult, bar] = ['.cb-trick', '.cb-score span', '.cb-score i', '.cb-bar b'].map(s => el.querySelector(s));
  const set = (e, text) => { if (e.textContent !== text) e.textContent = text; };
  return function draw(combo) { // combo: the tracker's `combo` (null when there is none)
    el.hidden = !combo; if (!combo) return;
    set(trick, combo.label); set(score, Math.round(combo.points).toLocaleString('en')); set(mult, '×' + combo.mult);
    bar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, combo.share)).toFixed(3) + ')';
  };
}

// flash(text, tone, key): the page's toasts; bank(pay): save the pay; chime(kind): a sound; area(): the current area's key.
export function comboHud({ flash, bank, chime, area }) {
  const tracker = comboTracker(), draw = comboStrip(), saved = stored(LS_BEST), bests = saved && typeof saved === 'object' ? saved : {};
  return {
    get best() { return Number(bests[area()]) || 0; },
    frame(dt, car, cars, ctx) { // ctx as skill.js's step(); call it each driving frame
      const r = tracker.step(dt, car, cars, ctx);
      if (r?.lost && r.points >= 100) { flash('Combo lost · ' + r.lost.toLowerCase(), 'bad', 'combo'); chime('fail'); }
      if (r?.banked && r.banked.points >= 100) {
        const { points, mult, pay } = r.banked, key = area(), record = points > (Number(bests[key]) || 0);
        if (record) { bests[key] = points; keep(LS_BEST, bests); }
        flash((pay ? '+$' + pay + ' · ' : '') + 'Combo ' + points.toLocaleString('en') + (mult > 1 ? ' (×' + mult + ')' : '') + (record ? ' · best here' : ''), 'money', 'combo');
        chime('coin'); if (pay) bank(pay);
      }
      draw(tracker.combo);
    },
    hide() { draw(null); }
  };
}
