// The other-drivers panel on the real-map page (O, or the Drivers button): whether you're online, who is near
// enough to show up, your driver name, and a link that puts a friend in the same streets. The pure helpers word
// the connection state (`driverStatus`) and sort the cars the server sent (`nearbyDrivers`); `driversPanel` draws
// and wires the panel. No DOM at import time, so the helpers stay Node-testable.
import { validUsername } from './multiplayer.js';

const TIP = 'Use 1–24 UTF-8 bytes, without surrounding spaces or control characters.';
const distance = m => m < 995 ? Math.max(5, Math.round(m / 5) * 5) + ' m' : (m / 1000).toFixed(1) + ' km';

// The cars the server reports, nearest first, each with a readable name and its distance in metres.
export function nearbyDrivers(cars, x, z, max = 8) {
  return (cars || []).filter(c => c && Number.isFinite(c.x) && Number.isFinite(c.z))
    .map(c => ({ id: c.id, name: c.username || 'Driver', metres: Math.hypot(c.x - x, c.z - z) }))
    .sort((a, b) => a.metres - b.metres)
    .slice(0, Math.max(0, max));
}

// How the panel heads the connection: a tone for the dot (`off`, `ready`, `connecting`, `online`, `offline`), a
// title and a line of help. `status` is carLink's onStatus; `started` is false while the start card is still up.
export function driverStatus({ online = true, started = true, status = '', nearby = 0 } = {}) {
  if (!online) return { tone: 'off', title: 'Driving alone', detail: 'Other drivers are off. Turn them on to meet players near you — and let them see you.' };
  if (!started) return { tone: 'ready', title: 'Ready to go online', detail: 'Start driving to meet other players here. Share the invite link so a friend drives the same streets.' };
  if (status === 'offline') return { tone: 'offline', title: 'Offline — retrying', detail: 'The car server could not be reached. It keeps trying in the background; check your connection if this lasts.' };
  const n = Math.max(0, Number(nearby) || 0);
  if (status === 'online') return n
    ? { tone: 'online', title: 'Online — ' + n + (n === 1 ? ' driver nearby' : ' drivers nearby'), detail: 'They show up on the road, on the minimap and with their name over the car. Share the invite link so more friends join.' }
    : { tone: 'online', title: 'Online — no one nearby yet', detail: 'Other drivers show up within a few hundred metres. Share the invite link below so a friend drives the same streets.' };
  return { tone: 'connecting', title: 'Connecting…', detail: 'Finding other drivers near this place.' };
}

// A driver-name <input>: checked as it's typed, rename(name) once it's committed (change or Enter). The Profile panel uses it too.
export function nameField(name, rename) {
  name.oninput = () => name.setCustomValidity(validUsername(name.value) ? '' : TIP);
  name.onchange = () => { name.oninput(); if (name.reportValidity()) rename(name.value); };
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } }); // (commit, not close the dialog)
}

// root is the panel's body. toggle(on), rename(name) and invite() are called when the player changes something;
// draw(view) shows a view = { online, started, status, name, cars, x, z } (cars: multiplayer.js cars, x/z: you).
export function driversPanel(root, { toggle = () => {}, rename = () => {}, invite = () => {} } = {}) {
  root.innerHTML = `<p class="drivers-state" data-tone="off" role="status"><i aria-hidden="true"></i><span data-title></span></p>
    <p class="drivers-detail"></p>
    <label class="setting">Other drivers online<input type="checkbox" data-online></label>
    <label class="setting">Driver name<input type="text" maxlength="24" autocomplete="nickname" spellcheck="false" required data-name></label>
    <h3 class="drivers-head">Nearby</h3>
    <ul class="drivers-list" aria-label="Other drivers nearby"></ul>
    <div class="travel-actions"><button type="button" data-invite>Copy invite link</button></div>`;
  const box = root.querySelector('.drivers-state'), title = root.querySelector('[data-title]'), detail = root.querySelector('.drivers-detail');
  const online = root.querySelector('[data-online]'), name = root.querySelector('[data-name]'), list = root.querySelector('.drivers-list');
  online.onchange = () => toggle(online.checked);
  nameField(name, rename);
  root.querySelector('[data-invite]').onclick = invite;
  let drawn = '';
  return {
    draw({ online: on = true, started = true, status = '', name: who = '', cars = [], x = 0, z = 0 } = {}) {
      const near = nearbyDrivers(cars, x, z), state = driverStatus({ online: on, started, status, nearby: cars.length });
      if (online.checked !== on) online.checked = on;
      if (document.activeElement !== name && name.value !== who) name.value = who;
      box.dataset.tone = state.tone; title.textContent = state.title; detail.textContent = state.detail;
      const sig = JSON.stringify([state.tone, cars.length, near.map(d => [d.name, Math.round(d.metres)])]);
      if (sig === drawn) return; drawn = sig;
      if (!near.length) {
        const empty = document.createElement('li'); empty.className = 'empty';
        empty.textContent = !on ? 'Other drivers are turned off.' : !started ? 'Drivers appear here once you start.'
          : status === 'online' ? 'No one within range yet.' : status === 'offline' ? 'Not connected — no one to show.' : 'Looking for drivers…';
        list.replaceChildren(empty); return;
      }
      list.replaceChildren(...near.map(d => {
        const li = document.createElement('li'), dot = document.createElement('i'), label = document.createElement('span'), away = document.createElement('small');
        dot.setAttribute('aria-hidden', 'true'); label.textContent = d.name; away.textContent = distance(d.metres);
        li.append(dot, label, away); return li;
      }), ...(cars.length > near.length ? [Object.assign(document.createElement('li'), { className: 'empty', textContent: '+' + (cars.length - near.length) + ' more within range' })] : []));
    }
  };
}
