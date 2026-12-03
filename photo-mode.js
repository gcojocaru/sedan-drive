// Photo mode for both drive pages (P): the game holds still, everything but the scene hides (html.photo), and the
// camera circles the car: drag (or the arrow keys) to go round it and up or down, the wheel (or + and −) to come
// closer or go further. Save picture downloads a PNG of the scene alone; Done, P or Esc goes back to driving.
// photoMode(canvas, around, can, height, onToggle) → { on, update(camera), shot() }
// around(): the point to circle, { x, y, z }; can(): whether it may open now (driving, no dialog up);
// height(x, z): the ground, which the camera stays above; onToggle(on): told whenever photo mode opens or closes
// (the pages silence the engine with it). The page renders, then calls shot() in the same frame.
export function photoMode(canvas, around, can = () => true, height = () => -Infinity, onToggle = () => {}) {
  // Camera positions are relative to the parked car, just like the manual orbit controls.
  const views = [], maxViews = 3, segmentMs = 2400;
  let playingSince = null;
  let yaw = 0, pitch = 0.3, dist = 8, want = false, drag = null;
  const style = document.createElement('style');
  style.textContent = `html.photo body > :not(canvas):not(.photo-bar) { visibility: hidden !important; }
.photo-bar { position: fixed; left: 50%; bottom: max(16px, env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 50;
  display: none; gap: 8px; align-items: center; padding: 8px 10px; border-radius: 12px; background: rgba(12, 16, 20, 0.72);
  color: #e8edf0; font: 13px/1.2 system-ui, sans-serif; backdrop-filter: blur(6px); }
html.photo .photo-bar { display: flex; flex-wrap: wrap; justify-content:center; width:max-content; max-width:calc(100vw - 32px); box-sizing:border-box; }
.photo-bar button:disabled { opacity:.4; cursor:default; }
.photo-bar span { opacity: 0.75; padding: 0 6px; }
.photo-bar button { font: inherit; color: inherit; background: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 8px; padding: 7px 12px; cursor: pointer; }
.photo-bar button:hover { background: rgba(255, 255, 255, 0.22); }`;
  const bar = document.createElement('div'); bar.className = 'photo-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Photo mode');
  bar.innerHTML = '<span>Drag to look round · wheel to zoom</span><button type="button" data-a="add">Add view</button><button type="button" data-a="play">Play path</button><button type="button" data-a="clear">Clear views</button><button type="button" data-a="save">Save picture</button><button type="button" data-a="done">Done (P)</button>';
  document.head.append(style); document.body.append(bar);
  const control = action => bar.querySelector('[data-a="' + action + '"]');
  function showControls() {
    control('add').textContent = 'Add view (' + views.length + '/' + maxViews + ')';
    control('add').disabled = views.length >= maxViews || playingSince !== null;
    control('play').textContent = playingSince === null ? 'Play path' : 'Stop path';
    control('play').disabled = views.length < 2;
    control('clear').disabled = !views.length;
  }
  function stopPath() {
    if (playingSince === null) return;
    playingSince = null;
    showControls();
  }
  const P = { on: false, update, shot };
  let previousFocus;
  function toggle(camera) {
    if (!P.on && !can()) return;
    P.on = !P.on; document.documentElement.classList.toggle('photo', P.on);
    if (P.on && camera) { // start from where the camera is, so the picture doesn't jump
      const a = around(), dx = camera.position.x - a.x, dy = camera.position.y - a.y, dz = camera.position.z - a.z;
      dist = Math.min(40, Math.max(2.5, Math.hypot(dx, dy, dz))); yaw = Math.atan2(-dz, dx); pitch = Math.min(1.45, Math.max(-0.1, Math.asin(dy / dist)));
    }
    views.length = 0; playingSince = null; drag = null; showControls();
    if (P.on) { previousFocus = document.activeElement; control('add').focus(); }
    else previousFocus?.focus();
    onToggle(P.on);
  }
  let cam = null;
  bar.addEventListener('click', e => {
    const action = e.target.closest('button')?.dataset.a;
    if (action === 'save') want = true;
    if (action === 'done') toggle();
    if (action === 'add' && views.length < maxViews) views.push({ yaw, pitch, dist });
    if (action === 'clear') { views.length = 0; stopPath(); }
    if (action === 'play' && views.length >= 2) playingSince = playingSince === null ? performance.now() : null;
    showControls();
  });
  addEventListener('keydown', e => {
    const was = P.on;
    if (e.code === 'KeyP' && !e.shiftKey && !e.repeat && !e.metaKey && !e.ctrlKey) toggle(cam); // (Shift+P: the performance stats)
    else if (P.on && e.code === 'Escape') toggle();
    if (!was && !P.on) return;
    if (P.on && (e.key === 'Tab' || (bar.contains(e.target) && ['Enter', ' '].includes(e.key)))) {
      e.stopImmediatePropagation(); return; // let the browser focus and activate toolbar buttons
    }
    e.preventDefault(); e.stopImmediatePropagation(); // photo mode has the keys (immediate: touch.js and gamepad.js send keys to window itself): the page's own don't drive the car meanwhile
    if (!P.on) return;
    const turn = { ArrowLeft: [0.06, 0], ArrowRight: [-0.06, 0], ArrowUp: [0, 0.04], ArrowDown: [0, -0.04] }[e.code];
    if (turn || ['+', '=', '-'].includes(e.key)) stopPath();
    if (turn) { yaw += turn[0]; pitch += turn[1]; }
    if (e.key === '+' || e.key === '=') dist *= 0.9;
    if (e.key === '-') dist *= 1.1;
  }, true); // (capture: before the page's own listeners)
  canvas.addEventListener('pointerdown', e => { if (P.on) { stopPath(); drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointermove', e => {
    if (!P.on || !drag) return;
    yaw -= (e.clientX - drag[0]) * 0.006; pitch += (e.clientY - drag[1]) * 0.004; drag = [e.clientX, e.clientY];
  });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('wheel', e => { if (P.on) { e.preventDefault(); stopPath(); dist *= Math.exp(e.deltaY * 0.001); } }, { passive: false });
  // places the camera while photo mode is on (true), else leaves it to the page (false)
  function update(camera) {
    cam = camera; if (!P.on) return false;
    if (playingSince !== null) {
      const step = Math.min(views.length - 1, (performance.now() - playingSince) / segmentMs);
      const i = Math.min(Math.floor(step), views.length - 2), a = views[i], b = views[i + 1];
      const t = step - i, blend = t * t * (3 - 2 * t);
      const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
      yaw = a.yaw + turn * blend;
      pitch = a.pitch + (b.pitch - a.pitch) * blend;
      dist = a.dist + (b.dist - a.dist) * blend;
      if (step === views.length - 1) stopPath();
    }
    pitch = Math.min(1.45, Math.max(-0.1, pitch)); dist = Math.min(40, Math.max(2.5, dist));
    const a = around(), r = Math.cos(pitch) * dist, x = a.x + Math.cos(yaw) * r, z = a.z - Math.sin(yaw) * r;
    camera.position.set(x, Math.max(a.y + Math.sin(pitch) * dist, height(x, z) + 0.3), z); camera.lookAt(a.x, a.y, a.z);
    camera.fov = 50; camera.near = 0.05; camera.updateProjectionMatrix();
    return true;
  }
  function shot() { // right after the frame is drawn, while the canvas still holds it
    if (!want) return; want = false;
    canvas.toBlob(b => { if (!b) return; const u = URL.createObjectURL(b), l = document.createElement('a'); l.href = u; l.download = 'sedan-drive-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.png'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }, 'image/png');
  }
  return P;
}
