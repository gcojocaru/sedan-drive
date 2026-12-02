// A drive's region is the 2×2 map squares round a grid corner (area-tiles.js regionAround); crossing its edge moves on to
// the 2×2 squares round where the car is, so it arrives in the middle of the next region, which shares two squares with
// the last.
import { HALF } from './osm-query.js';
import { regionAround, toLatLon, toLocal } from './area-tiles.js';

const DIRECTIONS = { west: [-1, 0], east: [1, 0], north: [0, -1], south: [0, 1] };
const COOLDOWN = 30_000;
const KEY = 'sedan-area-cooldown-v1';

export function crossedEdge(x, z, half = HALF) {
  if (Math.max(Math.abs(x), Math.abs(z)) <= half) return null;
  if (Math.abs(x) >= Math.abs(z)) return x < 0 ? 'west' : 'east';
  return z < 0 ? 'north' : 'south';
}

// region: where the drive is ({ lat, lon } of its middle); pose: the car's { x, z, … } there → the next region's middle and
// the car's pose in it, or null past the edge of the map
export function nextArea(region, pose) {
  const at = toLatLon(region, pose.x, pose.z);
  if (Math.abs(at.lat) > 84.5 || Math.abs(at.lon) > 179.5) return null; // (the map providers' range)
  const next = regionAround(at.lat, at.lon), p = toLocal(next, at.lat, at.lon);
  const inset = v => Math.max(-next.half + 2.5, Math.min(next.half - 2.5, v));
  return { lat: +next.lat.toFixed(4), lon: +next.lon.toFixed(4), entry: { ...pose, x: inset(p.x), z: inset(p.z) } }; // (the address keeps 4 decimals; the same region comes back from them)
}

export function travelDelay(deadline, now) {
  return Math.ceil(Math.max(0, Math.min(COOLDOWN, (Number(deadline) || 0) - now)) / 1000);
}

// The history entry keeps the timer across reloads even where localStorage is unavailable.
export function cooldownSeconds() {
  let deadline = history.state?.nextAreaAt || 0;
  try { deadline = Math.max(deadline, Number(localStorage.getItem(KEY)) || 0); } catch {}
  return travelDelay(deadline, Date.now());
}

export function startCooldown() {
  const nextAreaAt = Date.now() + COOLDOWN;
  history.replaceState({ ...history.state, nextAreaAt }, '');
  try { localStorage.setItem(KEY, String(nextAreaAt)); } catch {}
}

export function visitArea(visit) {
  const hash = '#' + visit.lat.toFixed(4) + ',' + visit.lon.toFixed(4) + '|' + encodeURIComponent(visit.name || '');
  history.replaceState({ visit, nextAreaAt: history.state?.nextAreaAt }, '', hash);
  location.reload();
}

// Share the same deadline with the boundary dialog and the failed-download retry.
export function cooldownButton(button, label, available = true) {
  const refresh = () => {
    const seconds = cooldownSeconds();
    button.disabled = !available || seconds > 0;
    const text = seconds && available ? label + ' (' + seconds + 's)' : label;
    if (button.textContent !== text) button.textContent = text;
  };
  refresh();
  const timer = setInterval(refresh, 250);
  return () => clearInterval(timer);
}

// describe(target) may word the dialog for the next region itself → { title, detail, label, enabled } (squares for sale)
export function edgePrompt({ dialog, title, detail, proceed, stay, destination, depart, departureNote = () => '', half = HALF, ready = () => false, describe = () => null, onOffer }) {
  let side = null, dismissed = null, target = null, stopTimer = null;
  stay.onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    stopTimer?.();
    dismissed = side;
    side = null;
    target = null;
  });
  proceed.onclick = async () => {
    if (!target || proceed.disabled || (cooldownSeconds() && !ready(target))) return;
    proceed.disabled = true;
    const next = target;
    target = null; // Accept just once, even if navigation yields a frame.
    stopTimer?.();
    if (await depart(next) === false && dialog.open && side) render();
  };

  function render() {
    stopTimer?.();
    target = destination(side);
    const d = target && describe(target);
    title.textContent = d?.title ?? 'Continue ' + side + '?';
    detail.textContent = (d?.detail ?? (target ? 'Load the next area and continue from this spot.' : 'Map coverage ends here. Turn back to keep driving in this area.')) + (target ? departureNote() : '');
    if (d?.enabled === false) { proceed.disabled = true; proceed.textContent = d.label; stopTimer = null; }
    else stopTimer = target && ready(target) ? (proceed.disabled = false, proceed.textContent = d?.label ?? 'Drive on', null) : cooldownButton(proceed, d?.label ?? 'Load next area', !!target);
  }
  return {
    offer(direction) {
      if (dialog.open || dismissed === direction) return;
      side = direction;
      render();
      dialog.showModal();
      stay.focus();
      onOffer?.();
    },
    move(x, z, edge = half) { // (edge: the region's half-size now; it changes when the car crosses into the next)
      if (!dismissed) return;
      const [dx, dz] = DIRECTIONS[dismissed];
      if (x * dx + z * dz < edge - 18) dismissed = null;
    },
    refresh() { dismissed = null; if (dialog.open && target) render(); }
  };
}
