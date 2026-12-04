// The real-map HUD's action menu: the secondary buttons live in `panel` behind one `toggle` button, so only the action that
// fits the moment (Start delivery, Full map ready, Start race…) stays on screen. Their ids, clicks and keys are untouched.
// hudMenu(toggle, panel, within) → set(open). Esc, a click outside `within` or choosing an item closes it.
export function hudMenu(toggle, panel, within) {
  const set = open => { panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); };
  toggle.addEventListener('click', () => { set(panel.hidden); toggle.blur(); }); // (blur: Space must keep driving, not re-press it)
  panel.addEventListener('click', e => { if (e.target.closest('button')) set(false); });
  addEventListener('pointerdown', e => { if (!panel.hidden && !within.contains(e.target)) set(false); }, true);
  addEventListener('keydown', e => { if (!panel.hidden && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); set(false); } }, true);
  return set;
}
