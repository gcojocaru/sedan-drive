// On-screen driving controls for touch screens, used by both drive pages. Each button presses a key: it sends the
// keydown / keyup a keyboard would, so the pages' own key handling drives the car and they need no touch code. The one
// exception is steering, which is analogue: a zone the thumb drags across, read by the page each frame (touchControls()
// returns steer(), passed to drive-core's readKeys like a pad's stick).
// Only steering, gas and brake/reverse stay on screen; the rest sits in a panel behind the ••• toggle.
// Shown on phones and tablets and after any touch; a real key press hides them again. While shown, <html> has the
// class touch-ui, so a page can move its own HUD out of the way. Creates its own elements and CSS.
const CSS = `
.tc{position:fixed;inset:0;pointer-events:none;z-index:10;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;font:600 14px "Helvetica Neue",Helvetica,Arial,sans-serif}
.tc>div{position:absolute;display:flex;gap:12px}
.tc button,.tc .tc-w{pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent;margin:0;padding:0;display:flex;flex-direction:column;align-items:center;justify-content:center;border:2px solid rgba(180,220,214,.42);background:rgba(9,18,21,.5);box-shadow:inset 0 0 18px rgba(0,0,0,.25);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);color:#eff6f4;font:inherit;white-space:nowrap;cursor:pointer;transition:background .1s,border-color .1s,box-shadow .1s}
.tc .on{background:rgba(104,230,211,.24);border-color:#68e6d3;box-shadow:0 0 18px rgba(104,230,211,.4),inset 0 0 18px rgba(104,230,211,.15)}
.tc-b small{color:#bcd2ce}
.tc-l{left:16px;bottom:100px}
.tc .tc-w{position:relative;flex-direction:row;justify-content:space-between;box-sizing:border-box;width:168px;height:72px;padding:0 8px;border-radius:36px;cursor:default}
.tc-w i{display:flex;opacity:.55}
.tc-w b{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:26px;box-sizing:border-box;border:2px solid rgba(239,246,244,.55);background:rgba(239,246,244,.14);transition:transform .15s}
.tc-w.on b{transition:none;border-color:#68e6d3;background:rgba(104,230,211,.3)}
.tc-r{right:16px;bottom:34px;align-items:flex-end}
.tc-p{display:flex;flex-direction:column;align-items:center;gap:12px}
.tc-b{width:72px;height:72px;border-radius:36px}
.tc-b small{font-size:10px;font-weight:500;opacity:.8}
.tc-gas{height:124px}
.tc .tc-more{width:40px;height:40px;border-radius:20px}
.tc-x{left:16px;right:16px;bottom:170px;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.tc-x[hidden]{display:none}
.tc .tc-s{padding:8px 10px;border-radius:16px;font-size:12px}`;
// The finger's offset right of the steering zone's middle (px; half: the zone's half width) → steer, left 1 … right -1:
// a small deadzone in the middle, finer near it (like a pad's stick), and the full lock a little short of the ends.
export const steerAt = (dx, half) => { const a = Math.min(1, Math.abs(dx) / (0.8 * half)); return a <= 0.1 ? 0 : -Math.sign(dx) * ((a - 0.1) / 0.9) ** 1.5; };
const icon = body => `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

// Steering, gas and brake/reverse are always there. In the panel: handbrake (held) and extras, [label, code] buttons
// for the page's other keys (lights, camera, radio…), pressed with one tap. Returns steer(): the steering zone's steer
// (left 1 … right -1) while a finger is on it, else undefined.
export function touchControls(extras = []) {
  const root = document.body.appendChild(document.createElement('div')), ups = [];
  root.className = 'tc'; root.appendChild(document.createElement('style')).textContent = CSS;
  const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
  const el = (parent, cls, html = '', tag = 'button') => { const e = parent.appendChild(document.createElement(tag)); e.className = cls; e.innerHTML = html; return e; };
  const hold = (parent, cls, html, code) => { // held for as long as the finger that pressed it is down, even if it slides off
    const b = el(parent, cls, html); let id = null;
    const up = e => { if (id === null || (e && e.pointerId !== id)) return; id = null; b.classList.remove('on'); key('keyup', code); };
    b.onpointerdown = e => { e.preventDefault(); if (id !== null) return; id = e.pointerId; b.setPointerCapture(id); b.classList.add('on'); key('keydown', code); };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = up; ups.push(up); return b;
  };
  const tap = (parent, cls, html, fn) => {
    const b = el(parent, cls, html);
    b.onpointerdown = e => e.preventDefault(); // keeps focus off the button, so a real Space or Enter can't press it again
    b.onclick = fn; return b;
  };
  const L = el(root, 'tc-l', '', 'div'), R = el(root, 'tc-r', '', 'div'), P = el(R, 'tc-p', '', 'div'), X = el(root, 'tc-x', '', 'div');
  // the steering zone: the knob follows the finger that pressed it (even off the zone) and springs back when it lifts
  const wheel = el(L, 'tc-w', '<i>' + icon('<path d="M15 5l-7 7 7 7"/>') + '</i><b></b><i>' + icon('<path d="M9 5l7 7-7 7"/>') + '</i>', 'div'), knob = wheel.querySelector('b');
  wheel.role = 'slider'; wheel.ariaLabel = 'Steering'; wheel.ariaValueMin = -100; wheel.ariaValueMax = 100; wheel.ariaValueNow = 0;
  let sid = null, steer;
  const aim = e => {
    const r = wheel.getBoundingClientRect(), half = r.width / 2, dx = e.clientX - r.left - half;
    steer = steerAt(dx, half); wheel.ariaValueNow = Math.round(-100 * steer);
    knob.style.transform = 'translateX(' + Math.max(28 - half, Math.min(half - 28, dx)) + 'px)';
  };
  const letGo = e => { if (sid === null || (e && e.pointerId !== sid)) return; sid = null; steer = undefined; wheel.classList.remove('on'); wheel.ariaValueNow = 0; knob.style.transform = ''; };
  wheel.onpointerdown = e => { e.preventDefault(); if (sid !== null) return; sid = e.pointerId; wheel.setPointerCapture(sid); wheel.classList.add('on'); aim(e); };
  wheel.onpointermove = e => { if (e.pointerId === sid) aim(e); };
  wheel.onpointerup = wheel.onpointercancel = wheel.onlostpointercapture = letGo; ups.push(letGo);
  const more = tap(P, 'tc-more', icon('<path d="M5 12h.01M12 12h.01M19 12h.01"/>'), () => { X.hidden = !X.hidden; more.classList.toggle('on', !X.hidden); });
  more.ariaLabel = 'More controls';
  hold(P, 'tc-b', 'Brake<small>Reverse</small>', 'ArrowDown'); hold(R, 'tc-b tc-gas', 'Gas', 'ArrowUp');
  X.hidden = true; hold(X, 'tc-s', 'Handbrake', 'Space');
  for (const [label, code] of extras) {
    const b = tap(X, 'tc-s', label, () => { key('keydown', code); key('keyup', code); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 150); });
  }
  const release = () => ups.forEach(u => u());
  const show = on => { root.style.display = on ? '' : 'none'; document.documentElement.classList.toggle('touch-ui', on); if (!on) release(); };
  show(matchMedia('(pointer: coarse)').matches);
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') show(true); }, true);
  addEventListener('keydown', e => { if (e.isTrusted) show(false); });
  addEventListener('blur', release);
  return () => steer;
}
