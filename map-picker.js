// The real-map page's start screens (drive-map.js): the title menu (continue, choose a city, a random one), then the map
// picker: search (Nominatim), a click on the map or the GPS, featured places, Surprise me and recent places (places.js),
// the car to drive (car-catalog.js, the ones not owned locked) and the player's progress. Drive stores the place and
// reloads the page on its address.
import { CARS, carOf, carSpec, carStats, carPrice, ownedCar, STARTER } from './car-catalog.js';
import { JOB_LEVELS, levelOf } from './delivery.js';
import { openProgress } from './player-progress.js';
import { regionAround, tileBounds } from './area-tiles.js';
import { snap } from './osm-query.js';
import { FEATURED, readRecent, addRecent, surprise } from './places.js';
import { stored, keep } from './storage.js';

const $ = id => document.getElementById(id);
const LS_PLACE = 'sedan-map-last-place-v1';
const LS_RECENT = 'sedan-map-recent-v1'; // the last places driven: [{ lat, lon, name }] (places.js)
export const LS_CAR = 'sedan-map-car-v1'; // a car id from car-catalog.js ('sedan' when unset)

// ---------------- Map picker ----------------
// Nominatim's usage policy: at most one request a second for the whole site, cache the results, no search-as-you-type.
// So searches run on submit and are remembered, and a clicked spot is named once, when you press Drive.
const GEO_KEY = 'sedan-geocode-cache-v1'; let nomLast = 0;
async function nominatim(path) {
  const saved = stored(GEO_KEY), cache = saved && typeof saved === 'object' ? saved : {};
  if (cache[path]) return cache[path].v;
  const wait = nomLast + 1100 - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait));
  nomLast = Date.now();
  const r = await fetch('https://nominatim.openstreetmap.org/' + path, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('place search replied ' + r.status);
  const v = await r.json();
  cache[path] = { v, t: Date.now() }; const ks = Object.keys(cache); if (ks.length > 60) ks.sort((a, b) => cache[a].t - cache[b].t).slice(0, ks.length - 60).forEach(k => delete cache[k]);
  keep(GEO_KEY, cache);
  return v;
}
export async function reverseName(lat, lon) {
  try {
    const a = (await nominatim('reverse?format=json&zoom=17&lat=' + lat.toFixed(4) + '&lon=' + lon.toFixed(4))).address || {};
    return [a.road || a.pedestrian || a.neighbourhood || a.suburb, a.city || a.town || a.village || a.county, a.country].filter(Boolean).join(', ');
  } catch { return ''; }
}
export function showPicker() {
  $('picker').style.display = 'block';
  const p = stored(LS_PLACE), last = Number.isFinite(p?.lat) && Number.isFinite(p?.lon) ? p : null;
  const map = L.map('map', { zoomControl: false, worldCopyJump: true }).setView(last ? [last.lat, last.lon] : [30, 0], last ? 15 : 2);
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' });
  L.control.layers({ Street: street, Satellite: sat }, null, { position: 'topright' }).addTo(map);
  let marker = null, rect = null, chosen = null, gpsMarker = null;
  for (const link of document.querySelectorAll('[data-corner]')) link.onclick = () => {
    location.hash = link.dataset.corner; location.reload();
  };
  let running = false;
  const go = $('go'), info = $('placeInfo'), gpsNote = $('gpsNote');
  const carSel = $('car'), carSpecLine = $('carSpec'), carStatsLine = $('carStats'); carSel.replaceChildren(...CARS.map(c => new Option(c.name, c.id)));
  const showCarSpec = () => { carSpecLine.textContent = carSpec(carSel.value); carStatsLine.textContent = carStats(carSel.value); }; // the character in plain words, and the maker's rated figures
  carSel.onchange = () => { keep(LS_CAR, carSel.value); showCarSpec(); };
  const lockCars = owned => { // cars not owned show their price and can't be picked: they're bought in the garage
    for (const o of carSel.options) { const c = carOf(o.value); o.disabled = !owned.includes(c.id); o.text = (o.disabled ? '🔒 ' : '') + c.name + (o.disabled ? ' · $' + carPrice(c.id).toLocaleString('en-US') : ''); }
    carSel.value = ownedCar(owned, stored(LS_CAR)); showCarSpec();
  };
  const career = ({ wallet: w, cars }) => { // the player's progress on the start screen, like a game's save slot
    const c = $('career'), n = w?.jobs || 0;
    c.querySelector('.lvl').textContent = 'Lv ' + (levelOf(n) + 1) + ' · ' + JOB_LEVELS[levelOf(n)].name;
    c.querySelector('.cash').textContent = '$' + (w?.cash || 0).toLocaleString('en-US');
    c.querySelector('.jobs').textContent = n + (n === 1 ? ' delivery' : ' deliveries') + ' · ' + cars.length + (cars.length === 1 ? ' car' : ' cars');
    c.hidden = false;
  };
  lockCars(STARTER); openProgress().then(p => { lockCars(p.initial.cars); career(p.initial); });
  function choose(lat, lon, name, fromGps) {
    lon = snap(((lon + 540) % 360) - 180); lat = snap(lat); // (tidy coordinates for the address; the region comes from the grid of squares)
    chosen = { lat, lon, name: name || '' };
    const r = regionAround(lat, lon), b = [r.tiles[0], r.tiles[3]].map(tileBounds); // the region you'll drive: its 2×2 squares
    const bounds = [[b[1].s, b[0].w], [b[0].n, b[1].e]];
    if (!marker) {
      rect = L.rectangle(bounds, { color: '#ffbd66', weight: 2, fillOpacity: 0.1, interactive: false }).addTo(map);
      marker = L.circleMarker([lat, lon], { radius: 8, color: '#fff', weight: 3, fillColor: '#ffbd66', fillOpacity: 1, interactive: false }).addTo(map);
    }
    marker.setLatLng([lat, lon]); rect.setBounds(bounds);
    go.disabled = false;
    info.textContent = name || lat.toFixed(4) + ', ' + lon.toFixed(4);
    gpsNote.hidden = !fromGps; if (fromGps) gpsNote.textContent = 'Picked from your GPS location';
  }
  map.on('click', e => { choose(e.latlng.lat, e.latlng.lng); if (map.getZoom() < 14) map.setView(e.latlng, 15); });
  const locateBtn = $('locateMe'), msg = $('searchMsg');
  locateBtn.addEventListener('click', () => {
    if (!navigator.geolocation) { msg.textContent = 'GPS is not available in this browser.'; return; }
    locateBtn.disabled = true; locateBtn.setAttribute('aria-busy', 'true'); locateBtn.querySelector('[data-label]').textContent = 'Finding your location…'; msg.textContent = '';
    navigator.geolocation.getCurrentPosition(async pos => {
      const lat = pos.coords.latitude, lon = pos.coords.longitude;
      if (!gpsMarker) { const icon = L.divIcon({ className: '', html: '<div class="gps-pin"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }); gpsMarker = L.marker([lat, lon], { icon, interactive: false, zIndexOffset: 1000 }).addTo(map); }
      else gpsMarker.setLatLng([lat, lon]);
      map.setView([lat, lon], 15);
      choose(lat, lon, '', true);
      info.textContent = lat.toFixed(4) + ', ' + lon.toFixed(4);
      msg.textContent = 'Location found. Confirm the spot on the map.';
      try { const name = await reverseName(lat, lon); if (chosen && Math.abs(chosen.lat - snap(lat)) < 0.0001 && Math.abs(chosen.lon - snap(((lon + 540) % 360) - 180)) < 0.0001) { chosen.name = name; info.textContent = name || info.textContent; } } catch {}
      locateBtn.disabled = false; locateBtn.removeAttribute('aria-busy'); locateBtn.querySelector('[data-label]').textContent = 'Use my location';
    }, err => {
      msg.textContent = err.code === 1 ? 'Location access was denied. Allow location access, or pick a place on the map.' : 'Could not get your location. Try again, or pick a place on the map.';
      locateBtn.disabled = false; locateBtn.removeAttribute('aria-busy'); locateBtn.querySelector('[data-label]').textContent = 'Use my location';
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  });
  if (last) choose(last.lat, last.lon, last.name);
  // one click to a place: featured city centres, a surprise, the player's recent places
  const recent = readRecent(stored(LS_RECENT));
  const jump = (lat, lon, name) => { map.setView([lat, lon], 15); choose(lat, lon, name); };
  const chip = (label, fn, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip ' + cls; b.textContent = label; b.onclick = fn; return b; };
  $('featured').append(chip('Surprise me', () => { const [n, la, lo] = surprise(Math.random(), last); jump(la, lo, n); }, 'surprise'), ...FEATURED.map(([n, la, lo]) => chip(n.split(' · ')[0], () => jump(la, lo, n))));
  $('recentK').hidden = !recent.length; $('recent').append(...recent.map(p => chip((p.name || p.lat.toFixed(3) + ', ' + p.lon.toFixed(3)).split(',')[0], () => jump(p.lat, p.lon, p.name))));
  $('searchForm').addEventListener('submit', async e => {
    e.preventDefault();
    const q = $('q').value.trim(); if (!q) return;
    msg.textContent = 'Searching…';
    try {
      const j = await nominatim('search?format=json&limit=1&q=' + encodeURIComponent(q.toLowerCase()));
      if (!j.length) { msg.textContent = 'No match. Try another search or click the map.'; return; }
      msg.textContent = '';
      const lat = +j[0].lat, lon = +j[0].lon;
      map.setView([lat, lon], 15);
      choose(lat, lon, j[0].display_name.split(',').slice(0, 3).join(',').trim());
    } catch { msg.textContent = 'Search failed. Click the map instead.'; }
  });
  // two screens: the title menu (continue, choose a city, a random one), then the map picker
  const title = $('title'), card = document.querySelector('#picker .card'), cont = $('continue');
  const screen = menu => { title.hidden = !menu; card.hidden = menu; if (!menu) setTimeout(() => map.invalidateSize()); };
  if (last) { cont.hidden = false; $('continueTo').textContent = (last.name || last.lat.toFixed(3) + ', ' + last.lon.toFixed(3)).split(',')[0]; }
  cont.onclick = () => { choose(last.lat, last.lon, last.name); go.click(); };
  function mode(run) {
    running = run;
    $('pickerHeading').textContent = run ? 'Choose a running route' : 'Choose your city';
    $('pickerHelp').textContent = run ? 'Pick a spot to find a nearby route on paths and sidewalks.' : "Search, tap the map, or use your GPS. The marked square is the area you'll drive.";
    $('carChoice').hidden = document.querySelector('.protos').hidden = run;
    $('runOptions').hidden = !run;
    go.querySelector('.go-label').textContent = run ? 'Preview run' : '▶ Start driving';
  }
  $('play').onclick = () => { mode(false); screen(false); };
  $('back').onclick = () => { mode(false); screen(true); };
  $('runMenu').onclick = () => { mode(true); screen(false); };
  $('parkRun').onclick = () => location.assign('Run.html');
  if (new URLSearchParams(location.search).has('run')) $('runMenu').click();
  $('random').onclick = () => { const [n, la, lo] = surprise(Math.random(), last); jump(la, lo, n); go.click(); };
  addEventListener('keydown', e => {
    if (e.key !== 'Enter' || $('picker').style.display === 'none' || e.target.closest?.('input,select,textarea')) return;
    if (e.target.closest?.('button')) return;
    if (!title.hidden) { e.preventDefault(); (last ? cont : $('play')).click(); } else if (!go.disabled) { e.preventDefault(); go.click(); }
  });
  go.addEventListener('click', async () => {
    if (!chosen || go.disabled) return;
    if (running) {
      location.assign('Run.html#' + chosen.lat.toFixed(4) + ',' + chosen.lon.toFixed(4) + '|' + encodeURIComponent(chosen.name));
      return;
    }
    go.disabled = true;
    if (!chosen.name) { go.querySelector('.go-label').textContent = 'Finding the address…'; chosen.name = await reverseName(chosen.lat, chosen.lon); }
    keep(LS_PLACE, chosen); keep(LS_RECENT, addRecent(recent, chosen));
    location.hash = chosen.lat.toFixed(4) + ',' + chosen.lon.toFixed(4) + '|' + encodeURIComponent(chosen.name);
    location.reload();
  });
}
