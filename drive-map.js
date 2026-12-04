import { cameraLook } from './camera-look.js';
import { ASPHALT } from './road-surfaces.js';
import { loadTerrain } from './terrain.js';
import * as THREE from 'three';
import { laneSpawn } from './road-layout.js';
import { deliveryHud } from './delivery-hud.js';
import { JOB_LEVELS, levelOf, levelText, stars } from './delivery.js';
import { openProgress } from './player-progress.js';
import { logStats } from './delivery-log.js';
import { cityPanel } from './city-panel.js';
import { createMinimap } from './minimap.js';
import { drivingAudio } from './driving-audio.js';
import { crossedEdge, nextArea, cooldownSeconds, startCooldown, visitArea, cooldownButton, edgePrompt } from './area-travel.js';
import { regionAround, toLocal, toLatLon, tileBounds } from './area-tiles.js';
import { missing, priceOf, pricesOf } from './areas.js';
import { CARS, carOf, carType, colourOf, carProps, carSpec, carStats, carVoice, loadCar, carPrice, ownedCar, STARTER } from './car-catalog.js';
import { readKeys, rigCar, repaint, step, syncCar, chaseCamera, orbitPose, bodyHit, roomAhead, setBeams, CAMERAS, nextCamera } from './drive-core.js';
import { speedometer } from './speedo.js';
import { photoMode } from './photo-mode.js';
import { flyover, pickLandmark } from './flyover.js';
import { carTuning, price, UPGRADES, PAINTS } from './garage.js';
import { garagePanel } from './garage-panel.js';
import { HALF, snap } from './osm-query.js';
import { FALLBACK_CREDIT, fetchSkyline } from './vector-fallback.js';
import { planSkyline } from './skyline.js';
import { farSkyline } from './skyline-mesh.js';
import { loadArea, haveTiles, fetchTiles } from './map-data.js';
import { FEATURED, readRecent, addRecent, surprise } from './places.js';
import { nextHint, readShown } from './hints.js';
import { buildWorld, TYPE_LABEL, HARD } from './world.js';
import { replaceRegion } from './region-transition.js';
import { blobTex, detectSoftwareGl, startRenderLoop } from './world-kit.js';
import { pointGrid } from './geom.js';
import { radio, radioHud, stationsNear } from './radio.js';
import { hudMenu } from './hud-menu.js';
import { parkedMode } from './parked.js';
import { touchControls } from './touch.js';
import { toasts } from './toast.js';
import { resultCard } from './result-card.js';
import { gamepad } from './gamepad.js';
import { cloudReady } from './cloud-layer.js';
import { createSky } from './sky.js';
import { WEATHERS, weatherNow, groundOf, windOf } from './weather.js';
import { nextChoice, hourIn, weatherIn, timeText, minuteTick } from './time-choice.js';
import { laneGraph, createTraffic, carAt, ranRed, roadLights, routeTo, LEVELS } from './traffic.js';
import { trafficCars } from './traffic-cars.js';
import { carLink, remoteCars, closing, toShared, fromShared, yawQuat, designOf, lookOf, validUsername, BRAKING, raceFlags } from './multiplayer.js';
import { driversPanel } from './drivers-panel.js';
import { playerCars } from './player-cars.js';
import { safely } from './safely.js';
import { deliveryNetwork } from './delivery.js';
import { raceSession, sharedGate } from './race-session.js';
import { planRaces, createRace, raceNow, progressOn, seedOf, courseId, areaKey, bestOf, withBest, readBests, formatTime, inviteUrl, readInvite, finishGate, gridSlot } from './race.js';
import { parkingAttempt } from './parking-challenge.js';
import { parkingMarker } from './parking-marker.js';
import { raceHud } from './race-hud.js';
import { ghostKey, ghostRecorder, ghostAt, loadGhost, saveGhost, soloSplits } from './race-ghost.js';
import { racePanel } from './race-panel.js';
import { trafficLights } from './traffic-lights.js';
import { walkGraph, createPedestrians, PEOPLE } from './pedestrians.js';
import { pedestrianFigures } from './pedestrian-figures.js';
import { showAppVersion } from './app-version.js';
import { perfHud } from './perf-hud.js';
import { mergeStatic } from './car-merge.js';
import { postFx } from './post-fx.js';
import { carProbe } from './car-probe.js';
import { carFx } from './car-fx.js';
import { QUALITY, pickQuality, pixelRatio, dynamicRes } from './quality.js';
import { stored, keep } from './storage.js';

showAppVersion();

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const $ = id => document.getElementById(id);
const LS_PLACE = 'sedan-map-last-place-v1';
const LS_CAR = 'sedan-map-car-v1'; // a car id from car-catalog.js ('sedan' when unset)
const LS_TRAFFIC = 'sedan-map-traffic-v1'; // index into LEVELS
const LS_HINTS = 'sedan-map-hints-v1'; // the just-in-time hints already shown (hints.js ids)
const LS_RECENT = 'sedan-map-recent-v1'; // the last places driven: [{ lat, lon, name }] (places.js)
const LS_PEOPLE = 'sedan-map-people-v1'; // index into PEOPLE (pedestrians.js)
const LS_ONLINE = 'sedan-map-online-v1'; // whether other players' cars show (true when unset)
const LS_USERNAME = 'sedan-map-username-v1'; // the display name sent with the player's online car
const LS_RACE = 'sedan-race-best-v1'; // best A→B race times, per area and course (race.js)
const DRIVERS = 24; // the most other players drawn
const LS_PERF = 'sedan-perf-v1'; // performance stats shown (true / false); both drive pages
const LS_QUALITY = 'sedan-quality-v1'; // graphics: 'auto' or an index into QUALITY (quality.js); both drive pages
const LS_RADIO_VOL = 'sedan-radio-volume-v1'; // radio volume 0..1; both drive pages

function backToMap() {
  const url = new URL(location.href);
  url.searchParams.delete('race'); url.searchParams.delete('host'); url.searchParams.delete('heat'); // (a race invite belongs to the place in its hash)
  history.replaceState(null, '', url.pathname + url.search);
  location.reload();
}
$('retry').onclick = () => location.reload();
$('pickAgain').onclick = backToMap;

const hm = location.hash.match(/^#(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:\|(.*))?$/);
const cornerPreview = /^#russian-hill(?:-rain|-park|-block(?:-rain)?)?$/.test(location.hash);
if (cornerPreview) {
  import('./russian-hill.js').then(corner => startGame(...corner.origin, location.hash.startsWith('#russian-hill-block') ? 'Russian Hill, San Francisco' : 'Lombard & Larkin, San Francisco', corner))
    .catch(error => showLoadError(error.message));
} else if (hm) startGame(+hm[1], +hm[2], hm[3] ? decodeURIComponent(hm[3]) : ''); // (not snapped: the region comes from the grid of squares, and a crossing's address must match its visit)
else showPicker();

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
async function reverseName(lat, lon) {
  try {
    const a = (await nominatim('reverse?format=json&zoom=17&lat=' + lat.toFixed(4) + '&lon=' + lon.toFixed(4))).address || {};
    return [a.road || a.pedestrian || a.neighbourhood || a.suburb, a.city || a.town || a.village || a.county, a.country].filter(Boolean).join(', ');
  } catch { return ''; }
}
function showPicker() {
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
  const go = $('go'), info = $('placeInfo'), gpsNote = $('gpsNote');
  const carSel = $('car'), carSpecLine = $('carSpec'), carStatsLine = $('carStats'); carSel.replaceChildren(...CARS.map(c => new Option(c.name, c.id)));
  const showCarSpec = () => { carSpecLine.textContent = carSpec(carSel.value); carStatsLine.textContent = carStats(carSel.value); }; // the character in plain words, and the maker's rated figures
  carSel.onchange = () => { keep(LS_CAR, carSel.value); showCarSpec(); };
  const lockCars = owned => { // cars not owned show their price and can't be picked: they're bought in the garage
    for (const o of carSel.options) { const c = carOf(o.value); o.disabled = !owned.includes(c.id); o.text = (o.disabled ? '🔒 ' : '') + c.name + (o.disabled ? ' · $' + carPrice(c.id).toLocaleString('en-US') : ''); }
    carSel.value = ownedCar(owned, stored(LS_CAR)); showCarSpec();
  };
  lockCars(STARTER); openProgress().then(p => lockCars(p.initial.cars));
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
      msg.textContent = 'Location found. Confirm the spot on the map, then drive.';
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
  go.addEventListener('click', async () => {
    if (!chosen || go.disabled) return;
    go.disabled = true;
    if (!chosen.name) { go.textContent = 'Finding the address…'; chosen.name = await reverseName(chosen.lat, chosen.lon); }
    keep(LS_PLACE, chosen); keep(LS_RECENT, addRecent(recent, chosen));
    location.hash = chosen.lat.toFixed(4) + ',' + chosen.lon.toFixed(4) + '|' + encodeURIComponent(chosen.name);
    location.reload();
  });
}

// ---------------- Game ----------------
function showLoadError(message, visit) {
  $('loadTitle').textContent = 'Area unavailable';
  $('loadMsg').textContent = message;
  $('spin').style.display = 'none';
  $('loadBtns').style.display = 'flex';
  if (visit?.from) {
    cooldownButton($('retry'), 'Try again');
    $('pickAgain').textContent = 'Return to your drive';
    $('pickAgain').onclick = () => visitArea(visit.from);
  }
}

// placeLat, placeLon: the place in the address (the pick, or the region's middle after crossing an edge); the world's
// origin is the middle of its region (area-tiles.js regionAround: the 2×2 squares round the grid corner nearest it)
async function startGame(placeLat, placeLon, placeName, corner) {
  // (let: crossing into the next region rebuilds the world round a new origin in place, crossTo)
  let region = corner ? { lat: placeLat, lon: placeLon, half: HALF, tiles: null } : regionAround(placeLat, placeLon), half = region.half;
  let lat0 = region.lat, lon0 = region.lon; const picked = corner ? { x: 0, z: 0 } : toLocal(region, placeLat, placeLon);
  const inviteParams = new URLSearchParams(location.search);
  const inviteCourse = readInvite(inviteParams.get('race')), inviteHeat = inviteParams.get('heat');
  const invitePending = !!inviteCourse;
  const saved = !corner && history.state?.visit;
  const visit = saved?.lat === placeLat && saved?.lon === placeLon ? saved : null;
  const entry = visit?.entry;
  let showCity = null; // (while the world is built: a frame of it from above, each time the status changes)
  const load = $('loading'), say = t => { $('loadMsg').textContent = t; showCity?.(); return new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); };
  load.style.display = 'flex';
  const progress = await openProgress(region.tiles ?? []);
  let { squares, wallet, garage, log, cars: ownedCars } = progress.initial;
  if (visit?.direction) $('loadTitle').textContent = 'Continuing ' + visit.direction;
  $('loadPlace').textContent = placeName || placeLat.toFixed(4) + ', ' + placeLon.toFixed(4);
  if (visit?.from && !(region.tiles && await haveTiles(region.tiles))) { // (already downloaded: no load on the map servers, no wait)
    if (cooldownSeconds()) {
      showLoadError('Please wait before loading this area again.', visit);
      return;
    }
    startCooldown();
  }
  const snapshot = corner && await corner.loadCorner();
  const terrainRequest = snapshot?.terrain ?? loadTerrain(lat0, lon0, undefined, undefined, half + 140);
  const liveReq = corner ? null : weatherNow(lat0, lon0, fetch).catch(e => (console.warn('No live weather', e), null)); // while the map loads
  await say('Checking for a saved map…');
  const { data, err, fallback, full } = snapshot ?? await loadArea(region, say);
  if (!data) {
    showLoadError('The map servers could not load this area' + (err ? ' (' + err.message + ')' : '') + '.', visit);
    return;
  }

  // ---- renderer / scene ----
  const softwareGl = detectSoftwareGl();
  const qPick = stored(LS_QUALITY) ?? 'auto';
  const coarse = matchMedia('(pointer: coarse)').matches, Q = softwareGl && qPick === 'auto' ? QUALITY[0] : QUALITY[pickQuality(qPick, { coarse, cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory })];
  const skyTiles = Q.skyline ? fetchSkyline(lat0, lon0, Q.skyline.radius, fetch).catch(() => null) : null; // the far skyline's tiles, downloading while the world is built
  const renderer = new THREE.WebGLRenderer({ antialias: !softwareGl && Q.msaa && !Q.post, logarithmicDepthBuffer: true }); // (with post-processing the HDR target antialiases)
  let resScale = 1, fx = null; const fit = () => { renderer.setPixelRatio(softwareGl ? 1 : pixelRatio(Q, devicePixelRatio, innerWidth, innerHeight, resScale)); renderer.setSize(innerWidth, innerHeight); fx?.setSize(); };
  fit(); const resTick = dynamicRes(s => { resScale = s; fit(); }); // slow frames lower the resolution a little, smooth ones win it back
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = !softwareGl; renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 5000);
  fx = softwareGl ? null : postFx(renderer, scene, camera, Q); const draw = () => fx ? fx.render() : renderer.render(scene, camera); // glow and colour grade (post-fx.js), or straight to the screen on Low

  await say('Preparing terrain…');
  let [terrain] = await Promise.all([terrainRequest, cloudReady]);
  const sky = createSky(renderer, scene, lat0, Q, undefined, (x, z) => terrain.height(x, z)), { TIMES, NIGHT } = sky;
  // ---- time of day and weather ----
  // 'live' follows the clock and the weather at this place right now; otherwise an index into TIMES / WEATHERS.
  const rainyPreview = corner && location.hash.endsWith('-rain');
  let live = await liveReq, tSel = entry?.time ?? (corner ? (rainyPreview ? 4 : 1) : 'live'), dayIdx = entry?.day ?? tSel, wSel = entry?.weather ?? (corner ? (rainyPreview ? 4 : 1) : 'live'), lowLight = false, dim = false, grip = 1;
  const hourOf = () => hourIn(tSel, TIMES, lon0, Date.now()), weatherOf = () => weatherIn(wSel, WEATHERS, live); // (time-choice.js)

  // The city builds in view: from high over the area, circling, lit for the time and weather the drive starts in, a
  // frame each time the status changes (streets, then buildings, trees, lamps…), with the card in a strip below.
  { const w = weatherOf(), lit = sky.set(hourOf(), tSel === NIGHT, w, groundOf(w).snow); fx?.look(lit.post); sky.placeShadow(0, 0);
    const t0 = performance.now(); load.classList.add('live');
    showCity = () => { const a = 0.6 + (performance.now() - t0) / 9000; camera.position.set(Math.cos(a) * 280, 200, Math.sin(a) * 280); camera.lookAt(0, 0, 0); draw(); }; }

  // ---- the region: everything built for its map goes in one group, so the next region can replace it (crossTo) ----
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), probe = new THREE.Sphere(V(), 3);
  async function buildRegion(world, data, region, terrain) {
    world.name = 'region';
    const map = await buildWorld(data.elements, region.lat, region.lon, world, say, terrain, { ...Q, half: region.half }, corner?.finishCorner);
    const { roads, paths, layout, signalPts, posts, glowTex, driveHeight, roadAt, crossPts, curbBlock } = map;
    const seen = (x, z) => frustum.intersectsSphere((probe.center.set(x, driveHeight(x, z) + 1, z), probe));
    const graph = laneGraph(roads, layout.junctions, region.half, signalPts);
    const lightsView = trafficLights(world, graph.signals, glowTex, driveHeight);
    const props = pointGrid(posts.concat(graph.signals.map(s => [s.x, s.z, 0.25, 0, 3.6])));
    const traffic = createTraffic(graph, { max: Q.cars, seen });
    const trafficView = trafficCars(world, 100, glowTex, driveHeight), onlineView = trafficCars(world, DRIVERS, glowTex, driveHeight);
    const walks = walkGraph(roads, paths, layout.junctions, { armBack: graph.armBack, roadAt, crossings: crossPts, curbBlock });
    const people = createPedestrians(walks, { max: Q.people, half: region.half, seen });
    const figures = pedestrianFigures(world, Q.people, driveHeight);
    const bayMarker = parkingMarker(world,map.parkingBay,driveHeight);
    return { ...map, bayMarker, world, graph, props, lightsView, traffic, trafficView, onlineView, people, figures };
  }
  let active = await replaceRegion(scene, null, new THREE.Group(), group => buildRegion(group, data, region, terrain));
  let world, updateTrees, driveHeight, curbBlock, blds, layout, roadAt, areaAt, inBuilding, furnitureHit, frontMat, wallMat, setLamps, setGround, flow, reflectLamps, reflectTraffic, glowTex, lampLight;
  let graph, props, lightsView, traffic, trafficView, onlineView, people, figures;
  function useRegion(map) {
    active = map;
    $('parkingButton').hidden = !map.parkingBay;
    ({ world, updateTrees, driveHeight, curbBlock, blds, layout, roadAt, areaAt, inBuilding, furnitureHit, frontMat, wallMat, setLamps, setGround, flow, reflectLamps, reflectTraffic, glowTex, lampLight,
      graph, props, lightsView, traffic, trafficView, onlineView, people, figures } = map);
  }
  useRegion(active);
  let carY = Infinity; // the level the car is on: on a bridge's deck or the street under it (world.js driveHeight)
  const ground = (x, z) => driveHeight(x, z, carY); // (for what is made once: the region's ground at the time, at the car's level)

  // ---- car ----
  await say('Placing the car…');
  let carId = ownedCar(ownedCars, stored(LS_CAR)); // (a car not owned, or no longer in the catalog, falls back to the sedan)
  const CAR = await loadCar(carId).catch(e => (console.warn(carOf(carId).name + ' did not load, using the sedan', e), carId = 'sedan', loadCar('sedan'))), car = CAR.car;
  const SPEC = carProps(carId); // the car's own character on the pedals (the sedan's, if the model didn't load)
  const rig = rigCar(CAR), body = CAR.body; // (a Sketchfab car's own outline; the sedan's when it has none)
  let tuning = carTuning(garage);
  repaint(CAR, tuning.paint);
  const me = { x: 0, z: 0, h: 0, v: 0 };
  const occluded = (x, z, y) => inBuilding(x, z, y) || props.near(x, z, y, 0.4); // what the chase camera pulls in front of
  // shortcut: the VAZ's factory paint is a texture, so it isn't avoided; sample its colour if traffic copies it
  const avoidMine = (map = active) => { const c = CAR.paint && !CAR.paint.map ? CAR.paint.color : null; map.trafficView.avoid(c); map.parkedPaint(c); }; avoidMine(); // no other car wears the player's paint
  const ear = { x: 0, z: 0, fx: 1, fz: 0, vx: 0, vz: 0, wet: 0, snow: 0, me }, look = V(0, 0, 0); // the camera, listening to the traffic
  const SOLID = { bld: 'wall', car: 'car', traffic: 'car', post: 'post' }; // what blocked() hits → its crash sound
  let hitCar = null, hitPerson = null; // the traffic car and the pedestrian blocked() last found
  {
    const mk = (tex, w, d, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.07, z); m.renderOrder = 2; car.add(m); };
    mk(blobTex(0.35, 0.6), 5.0, 2.1, -0.05, 0); const tb = blobTex(0.1, 0.8); for (const x of [1.32, -1.31]) for (const z of [0.735, -0.735]) mk(tb, 0.55, 0.34, x, z);
  }
  scene.add(car);
  // glows on the head and tail lights while they are on
  const glowMat = c => new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const headGlow = glowMat(0xfff1dc), tailGlow = glowMat(0xff2a1a), tails = [], headLamp = new THREE.Box3();
  car.updateMatrixWorld(true);
  car.traverse(o => { if (o.isMesh && o.material === CAR.headMat) headLamp.expandByObject(o); });
  for (const l of CAR.lights.low) {
    const s = new THREE.Sprite(headGlow); s.position.copy(l.position);
    // (the beams start at the nose, but the glow must sit on the model's lenses: a Dacia's are half a metre further back)
    if (headLamp.isEmpty()) s.position.x += 0.12;
    else {
      s.position.x = Math.min(s.position.x, headLamp.max.x - 0.03);
      s.position.y = (headLamp.min.y + headLamp.max.y) / 2;
      s.position.z = Math.max(headLamp.min.z + 0.05, Math.min(headLamp.max.z - 0.05, s.position.z));
    }
    s.scale.setScalar(1.1); car.add(s);
  }
  car.traverse(o => { if (o.isMesh && (o.name === 'tail_brake' || o.material === CAR.tailMat || o.material === CAR.brakeRevMat)) tails.push(new THREE.Box3().setFromObject(o).getCenter(V())); });
  mergeStatic(car); // the car's still parts in a few draw calls (after the lookups above)
  const reflect = carProbe(renderer, scene, car, softwareGl ? 0 : Q.probe); // the car reflects the street around it
  const carfx = carFx(scene, Q, ground); // tyre smoke, skid marks, spray and sparks
  for (const c of tails) { const s = new THREE.Sprite(tailGlow); s.position.copy(car.worldToLocal(c)).add(V(-0.1, 0, 0)); s.scale.setScalar(0.6); car.add(s); }

  const st = { pos: V(), h: 0, v: 0, steer: 0, spin: 0, roll: 0, pitch: 0, slip: 0 };
  const cam = chaseCamera(camera, car, ground);
  function place(x, z, h) {
    st.pos.set(x, 0, z); st.h = h; st.v = 0; st.steer = 0; st.slip = 0; carY = Infinity; // (put down on a deck if there is one)
    cam.reset(st);
  }
  let drivers = [], driverBodies = [], solid = [], cars = [], link = null, sent = null, slowing = false, joined = -1; // (joined: the design we joined with)
  // a place to start (or reset to) must let the car drive off: its body and the 8 m ahead clear of buildings and furniture
  const stuck = (x, z, h, map = active) => !roomAhead(x, z, h, (x, z, h) => bodyHit(x, z, h, (wx, wz) => map.inBuilding(wx, wz, 0.6), body) || map.furnitureHit(x, z, h));
  const spawn = entry ?? (location.hash.startsWith('#russian-hill-block') ? curbBlock?.approach : location.hash === '#russian-hill-park' ? corner?.parkApproach : corner?.approach);
  const start = laneSpawn(layout.spawnSegments, spawn?.x ?? picked.x, spawn?.z ?? picked.z, spawn?.h, half, stuck); // (a new place: the lane nearest the pick)
  if (spawn && !blocked(spawn.x, spawn.z, spawn.h)) place(spawn.x, spawn.z, spawn.h);
  else if (start) place(start.x, start.z, start.h);
  else {
    // On a car park with no mapped lanes the origin can be an occupied bay.
    const h = entry?.h ?? 0;
    let x = picked.x;
    while (x < half-6 && blocked(x,picked.z,h)) x += 5;
    place(x,picked.z,h);
  }

  // ---- state / lights ----
  const keys = {}; let started = false, camMode = entry?.camera ?? 0, head = false, night = false, shake = 0, garageT = 0;
  if (CAR.noInside && camMode === 1) camMode = 0; // (a saved view must not put us inside a car with no cabin)
  const lowBeams = CAR.lights.low.map(light => ({
    light, angle: light.angle, targetZ: light.target.position.z
  }));
  function setLights() {
    CAR.headMat.emissiveIntensity = head ? 6 : 0;
    for (const { light, angle, targetZ } of lowBeams) {
      // Spread the low beams toward both road edges. The high beams cover the lane ahead.
      light.angle = night ? 0.65 : angle;
      light.target.position.z = night ? 2.3 * Math.sign(light.position.z) : targetZ;
    }
    setBeams(CAR, head, head && night && !dipped);
  }
  // High beams dip for a car ahead, oncoming or in front (60 m, in a cone ahead), as auto high beam does, and come back
  // up 1.5 s after it's gone: full beams lit a white car brighter than its own lamps.
  let dipped = false, dipFor = 0;
  function autoDip(dt) {
    if (!(head && night)) { dipFor = 0; dipped = false; return; }
    const fx = Math.cos(st.h), fz = -Math.sin(st.h);
    const ahead = traffic.cars.some(c => { const dx = c.x - st.pos.x, dz = c.z - st.pos.z, d = Math.hypot(dx, dz); return d > 2 && d < 60 && dx * fx + dz * fz > 0.8 * d; });
    dipFor = ahead ? 1.5 : Math.max(0, dipFor - dt);
    if (dipped !== dipFor > 0) { dipped = dipFor > 0; setLights(); }
  }
  const flash = toasts(); // flash(text, tone, key)

  const timeSel = $('timeSel'), wxSel = $('wxSel'), pick = v => v === 'live' ? v : +v;
  timeSel.append(new Option('Live time', 'live'), ...TIMES.map(([name], i) => new Option(name, i)));
  wxSel.append(new Option('Live weather', 'live'), ...WEATHERS.map((w, i) => new Option(w.label, i)));
  timeSel.onchange = () => { tSel = pick(timeSel.value); applyTime(); };
  wxSel.onchange = () => { wSel = pick(wxSel.value); applyTime(); };
  const trafficSel = $('trafficSel'), storedLevel = Number(stored(LS_TRAFFIC) ?? (corner ? 1 : 2));
  trafficSel.append(...LEVELS.map(([name], i) => new Option(name, i)));
  trafficSel.value = LEVELS[storedLevel] ? storedLevel : 2;
  trafficSel.onchange = () => { keep(LS_TRAFFIC, trafficSel.value); traffic.setLevel(+trafficSel.value, st.pos.x, st.pos.z); };
  traffic.setLevel(+trafficSel.value, st.pos.x, st.pos.z);
  const peopleSel = $('peopleSel'), storedPeople = Number(stored(LS_PEOPLE) ?? 2);
  peopleSel.append(...PEOPLE.map(([name], i) => new Option(name, i)));
  peopleSel.value = PEOPLE[storedPeople] ? storedPeople : 2;
  const gfxSel = $('gfxSel'); gfxSel.append(new Option('Auto (' + QUALITY[pickQuality('auto', { coarse, cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory })].name + ')', 'auto'), ...QUALITY.map((q, i) => new Option(q.name, i)));
  gfxSel.value = String(qPick); gfxSel.onchange = () => { keep(LS_QUALITY, gfxSel.value === 'auto' ? 'auto' : +gfxSel.value); visitArea({ lat: placeLat, lon: placeLon, name: placeName, entry: pose() }); }; // (antialias is fixed when the renderer is made: reload here)
  peopleSel.onchange = () => { keep(LS_PEOPLE, peopleSel.value); people.setLevel(+peopleSel.value, st.pos.x, st.pos.z); };
  people.setLevel(+peopleSel.value, st.pos.x, st.pos.z);
  let skyline = null; // the far skyline, once its tiles are in (High and Medium)
  let intro = null, introT = 0; // the flight in over the area before the start (flyover.js), and how far into it (s of frames)
  function showTime(announce) {
    const text = timeText({ tSel, wSel, times: TIMES, hour: hourOf(), lon: lon0, weather: weatherOf(), live });
    $('tod').textContent = text; if (announce) flash(text, '', 'time');
  }
  function applyTime(announce) {
    if (tSel !== NIGHT) dayIdx = tSel;
    const w = weatherOf(), ground = groundOf(w); // wet roads, snow on the ground and roofs, and how well the tyres grip
    let e, murky, post; ({ night, e, lowLight, murky, post } = sky.set(hourOf(), tSel === NIGHT, w, ground.snow)); fx?.look(post);
    camera.far = Math.max(scene.fog.far + 30, skyline ? skyline.far + half * 1.5 : 0); // nothing past the fog shows (but the far skyline), so nothing past it is drawn
    setGround(ground.wet, ground.snow, windOf(w)); grip = tuning.grip(ground.grip); ear.wet = ground.wet; ear.snow = ground.snow;
    if (frontMat) frontMat.emissiveIntensity = night ? 0.60 : e < 0 ? 0.25 : 0;
    wallMat.emissiveIntensity = night ? 1.6 : e < 0 ? 0.9 : 0; skyline?.night(wallMat.emissiveIntensity);
    setLamps(lowLight);
    if ((lowLight || murky) && !dim) head = true; // headlights come on when it gets dark or murky, and stay off if you switch them off
    dim = lowLight || murky;
    setLights();
    timeSel.value = tSel; wxSel.value = wSel; $('wxCredit').hidden = !(wSel === 'live' && live);
    showTime(announce);
  }
  applyTime();
  if (entry) { head = entry.headlights; setLights(); }
  let minutes = 0;
  setInterval(() => {
    if (parked?.on) { minutes++; return; } // (the frozen city needs no sun or weather updates; leaving catches up)
    const tick = minuteTick(++minutes, tSel, wSel);
    if (tick === 'weather') weatherNow(lat0, lon0, fetch).then(w => { live = w; applyTime(); }, () => { });
    else if (tick === 'sun') applyTime(); else showTime();
  }, 60000);
  // Other players (multiplayer.js): our pose goes out in the shared frame, theirs come back into this region's.
  const remote = remoteCars(), driversEl = $('drivers');
  const safe = safely((part, e) => { console.error(part, e); flash('Problem with ' + part + ': ' + (e?.message || e), 'bad', 'problem'); }); // (told once, on screen, so it can be reported)
  const myDesign = () => designOf(carType(carId), PAINTS.findIndex(p => p[0] === garage.paint)); // our car and its paint, for the others
  const lookFor = c => c.look ??= (L => { const hex = PAINTS[L.paint]?.[2] ?? null; return { type: L.type, hex, color: new THREE.Color(hex ?? colourOf(L.type)) }; })(lookOf(c.design));
  const realCars = playerCars(scene, type => loadCar(CARS[type]?.id ?? 'sedan'), { max: () => softwareGl ? 0 : Math.max(Q.players, race ? 4 : 0), height: (x, z, y) => driveHeight(x, z, y) }); // drivers: the other players here now (solid: those to crash into); cars: traffic and them
  const myFlags = () => (slowing ? BRAKING : 0) | (race ? raceFlags(race.course.id, race.started) : 0);
  const myState = () => { // (while the next region is built the car has no place in either: the last one sent stands)
    if (rebuilding) return sent && { ...sent, velocity: [0, 0, 0], flags: myFlags() };
    const { x, z } = st.pos, ll = toLatLon(region, x, z), [sx, sz] = toShared(ll.lat, ll.lon), up = carY - driveHeight(x, z);
    const way = st.h + (st.slip || 0); // (the way it's travelling, which in a slide isn't the way it points)
    return sent = { position: [sx, up > 0 && up < 1e4 ? up : 0, sz], rotation: yawQuat(st.h), velocity: [Math.cos(way) * st.v, 0, -Math.sin(way) * st.v], flags: myFlags() };
  };
  const placeHere = (x, z) => { const ll = fromShared(x, z), p = toLocal(region, ll.lat, ll.lon); return Math.max(Math.abs(p.x), Math.abs(p.z)) < half + 60 ? p : null; };
  function otherDrivers(t) {
    const was = drivers.length; drivers = remote.at(t, placeHere); if (drivers.length > DRIVERS) drivers.length = DRIVERS;
    driverBodies = [];
    const launching = !!(race && race.started && race.startAt && raceNow() - race.startAt < 3000); // (let the grid pull away through each other)
    for (const c of drivers) {
      c.y = driveHeight(c.x, c.z) + c.up + 0.5; c.color = lookFor(c).color; // (the level it's on: a deck, or the street under it; its paint)
      const physical = c.collision; if (!physical.active) { c.ghost = false; continue; }
      driverBodies.push(physical);
      // one that is inside our car (the same start, a reset, or each seeing the other a moment late) would hold both
      // for good: it's passed through till they part. Either outline in the other's body counts. At GO the whole grid
      // is passed through for three seconds, so a car still waiting at the line cannot box in the cars behind it.
      const d = Math.hypot(physical.x - st.pos.x, physical.z - st.pos.z), sameRace = !!(race && session.heat?.racers.some(r => !r.left && r.id === c.networkId));
      c.ghost = (launching && sameRace) || (d < 5.5 && (c.ghost || !!bodyHit(st.pos.x, st.pos.z, st.h, (wx, wz) => carAt([physical], wx, wz), body) || !!bodyHit(physical.x, physical.z, physical.h, (wx, wz) => carAt([st.pos], wx, wz, st.h))));
      physical.ghost = c.ghost;
    }
    solid = driverBodies.some(c => c.ghost) ? driverBodies.filter(c => !c.ghost) : driverBodies;
    cars = drivers.length ? traffic.cars.concat(drivers) : traffic.cars;
    if (drivers.length !== was) updateDrivers();
    if (!was && drivers.length) flash(drivers.length > 1 ? drivers.length + ' other drivers are nearby' : 'Another driver is nearby', 'good', 'online');
  }
  // The Drivers panel: on/off, name, who's nearby and an invite link (drivers-panel.js). Its dot on the HUD button
  // follows the connection, and the link is the address you're driving at, so a friend opens it in the same streets.
  let online = stored(LS_ONLINE) !== false, username = stored(LS_USERNAME), linkState = 'off', saidOnline = false;
  username = validUsername(username) ? username : 'Driver ' + Math.floor(1000 + Math.random() * 9000);
  keep(LS_USERNAME, username);
  async function copyText(text, message = 'Link copied', key = 'invite') {
    try { await navigator.clipboard.writeText(text); flash(message, 'good', key); return; } catch {}
    try {
      const field = document.createElement('textarea'); field.value = text; field.setAttribute('readonly', ''); field.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.append(field); field.select(); const done = document.execCommand('copy'); field.remove();
      flash(done ? message : 'Could not copy the link', done ? 'good' : 'bad', key);
    } catch { flash('Could not copy the link', 'bad', key); }
  }
  const copyInvite = () => {
    const url = new URL(location.href);
    url.searchParams.delete('race'); url.searchParams.delete('host'); url.searchParams.delete('heat'); // (this is the place link, not a race invite)
    copyText(url.toString(), 'Invite link copied — send it to a friend');
  };
  const driversView = () => ({ online, started, status: linkState, name: username, cars: drivers, x: st.pos.x, z: st.pos.z });
  const driversUi = driversPanel($('driversBody'), {
    toggle: on => { online = on; keep(LS_ONLINE, on); if (started) goOnline(); else updateDrivers(); if (started) flash(on ? 'Other drivers online' : 'Other drivers off — you drive alone', on ? 'good' : '', 'online'); },
    rename: value => { if (!validUsername(value) || value === username) return; username = value; keep(LS_USERNAME, value); if (started) goOnline(); else updateDrivers(); },
    invite: copyInvite
  });
  function goOnline() {
    link?.close(); link = null; remote.clear();
    linkState = online ? 'connecting' : 'off';
    if (!online) { drivers = []; driverBodies = []; solid = []; cars = traffic.cars; }
    else link = carLink({
      design: joined = myDesign(), plain: carType(carId), username, getState: myState,
      onRace: msg => session.receive(msg),
      onCars: (list, tick) => remote.push(list, performance.now() / 1000, tick),
      onStatus: s => {
        const was = linkState; linkState = s; updateDrivers();
        if (s === 'online') tryInvite();
        if (s === 'offline' && session.disconnect()) {
          leaveRace(true);
          flash('Disconnected from the heat', 'bad', 'race');
        }
        if (s === 'online' && was !== 'online' && !saidOnline) { saidOnline = true; flash('You are online — other drivers can see you', 'good', 'connection'); }
        else if (s === 'offline' && was === 'online') flash('Multiplayer offline — reconnecting', 'bad', 'connection');
      }
    });
    updateDrivers();
  }
  function updateDrivers() {
    const n = online ? drivers.length : 0;
    $('driversDot').className = 'drivers-dot ' + (!online ? 'off' : !started ? 'ready' : linkState === 'online' ? 'online' : linkState === 'offline' ? 'offline' : 'connecting');
    const label = $('driversButton').querySelector('[data-label]'), text = n ? 'Drivers · ' + n : 'Drivers';
    if (label.textContent !== text) label.textContent = text;
    if (driversEl.open) driversUi.draw(driversView());
  }
  updateDrivers();
  // (another player's car only stops a move towards it: backing or steering away from one always works)
  function blocked(x, z, h, map = active, edge = half, others = solid) {
    const hit = bodyHit(x, z, h, (wx, wz) => crossedEdge(wx, wz, edge) || (map.inBuilding(wx, wz, 0.6) && 'bld') || ((hitCar = map.traffic.hit(wx, wz) || closing(carAt(others, wx, wz), st.pos.x, st.pos.z, x, z)) && 'traffic'), body);
    if (hit) return hit;
    if ((hitPerson = map.people.hit(x, z, h))) return 'person';
    const object = map.furnitureHit(x,z,h);
    return object === 'car' ? 'car' : object ? 'post' : null;
  }

  const showWallet = () => { // cash, deliveries and the level they reached (and how many more to the next)
    const i = levelOf(wallet.jobs), up = JOB_LEVELS[i + 1], from = JOB_LEVELS[i].from;
    $('wallet').hidden = !wallet.jobs && !wallet.cash;
    $('walletCash').textContent = '$' + wallet.cash;
    $('walletLevel').textContent = JOB_LEVELS[i].name + ' · ' + wallet.jobs + (wallet.jobs === 1 ? ' delivery' : ' deliveries') + ' · ' + squares.squares.length + ' squares' + (up ? ' · ' + (up.from - wallet.jobs) + ' to go' : ' · top level');
    $('walletBar').style.width = (up ? 100 * (wallet.jobs - from) / (up.from - from) : 100) + '%';
  };
  showWallet();
  const results = resultCard((kind, i) => sound.chime(kind, i));
  let delivery, pendingPayment = null, paying = false;
  // Courses and personal bests are local. The relay owns shared heat membership and results.
  const raceEl = $('race');
  let race = null, raceCourses = null, raceCourseMap = null, raceView = null, raceViewMap = null, raceRecorded = false, raceBests = readBests(stored(LS_RACE));
  let raceCustom = { a: null, b: null, course: null }, racePanelAt = 0, awaitingInvite = null;
  const session = raceSession(() => link, applyHeat, message => {
    flash(message, 'bad', 'race');
    if (raceEl.open) drawRace();
    raceStatus(1);
  });
  async function collectPayment() {
    if (paying) return;
    paying = true;
    const { receipt, time } = pendingPayment;
    const result = await saveProgress(progress.deliver(receipt, stars(receipt), time), 'Delivery payment');
    paying = false;
    if (!result) { showSaveStatus('Delivery payment could not be saved.'); return; }
    pendingPayment = null;
    showSaveStatus();
    const jobs = result.state.wallet.jobs, now = levelOf(jobs), up = now > levelOf(jobs - 1) ? 'Level ' + (now + 1) + ' · ' + JOB_LEVELS[now].name + ': ' + levelText(now) : '';
    results.show(receipt, jobs, up); if (up) flash(up, 'gold');
  }
  const makeDelivery = map => deliveryHud(map.world, map.graph, map.furnitureHit, $('jobButton'), $('jobStage'), $('jobDistance'), $('jobHandoff'), flash, receipt => {
    pendingPayment = { receipt, time: Date.now() };
    collectPayment();
  }, () => levelOf(wallet.jobs), ground);
  delivery = makeDelivery(active);
  let parking = null;
  function leaveParking() {
    parking = null;
    if (active.bayMarker) active.bayMarker.visible = false;
    $('parkingStatus').hidden = true;
    $('parkingButton').querySelector('[data-label]').textContent = 'Precision parking';
  }
  function startParking() {
    if (!started || paused() || !active.parkingBay) return;
    if (delivery.target || (race && race.phase !== 'finished')) { flash('Finish or leave your current activity first'); return; }
    const bay = active.parkingBay, {x,z,h} = bay.start;
    traffic.clear(x,z,14); people.clear(x,z,14);
    if (blocked(x,z,h)) { flash('The approach is occupied. Try again in a moment.'); return; }
    if (race) leaveRace(true);
    clearKeys(); place(x,z,h);
    parking = parkingAttempt(bay,body);
    active.bayMarker.visible = true;
    $('parkingStatus').hidden = false;
    $('parkingTitle').textContent = 'Reverse into the marked bay';
    $('parkingDetail').textContent = 'Stop fully inside, centered and straight.';
    $('parkingButton').querySelector('[data-label]').textContent = 'Retry parking';
  }
  function scoreParking(dt,contact) {
    const result = parking.update(st.pos.x,st.pos.z,st.h,st.v,dt,!!contact);
    if (!result) return;
    parking = null;
    $('parkingTitle').textContent = 'Parked · ' + result.stars + '/3 stars';
    $('parkingDetail').textContent = 'Inside · ' + (result.aligned ? 'Aligned' : 'Off alignment') + ' · ' + (result.clean ? 'Clean' : 'Contact');
    sound.chime('coin');
  }
  $('parkingButton').onclick = () => { startParking(); $('parkingButton').blur(); };
  $('leaveParking').onclick = leaveParking;
  function toggleDelivery() {
    if (started && !paused()) {
      if (pendingPayment) collectPayment();
      else {
        leaveParking();
        if (race && !delivery.target) { leaveRace(true); flash('Race left — you are on a delivery', ''); }
        delivery.toggle(st.pos.x,st.pos.z,st.h);
      }
    }
  }
  $('jobButton').onclick = () => { toggleDelivery(); $('jobButton').blur(); };
  const TUNE = { power: 7.4 * tuning.power * SPEC.power, idle: 0.5, vtop: SPEC.top, brake: tuning.brake * SPEC.brake };
  // ---- garage: delivery money buys upgrades and paint (G) ----
  const garageEl = $('garage'), shop = garagePanel($('garageItems'), async item => {
    if (item.startsWith('car:')) { switchCar(item.slice(4)); return; }
    const bought = await saveProgress(progress.buyItem(item, price(garage, item)), 'Garage purchase');
    if (!bought) return;
    const fit = UPGRADES[item], paint = PAINTS.find(p => p[0] === item); // say what the money did (the bars move too)
    flash(fit ? fit.label + ' fitted — ' + fit.levels[garage.levels[item] - 1][1] : 'Painted in ' + paint[1], fit ? 'good' : 'money');
  }, carId);
  async function switchCar(id) { // buy it if need be, then reload here in it (the car is loaded with the world)
    if (!ownedCars.includes(id)) { if (!await saveProgress(progress.buyCar(id, carPrice(id)), 'Car purchase')) return; flash(carOf(id).name + ' bought', 'money'); }
    if (delivery.target) { flash('Finish or cancel the delivery, then switch cars in the garage', 'bad'); return; }
    keep(LS_CAR, id); visitArea({ lat: placeLat, lon: placeLon, name: placeName, entry: pose() });
  }
  // ---- the City panel: the delivery dashboard (L, the City button) ----
  // ---- the City panel (L, the City button): the delivery dashboard, and the map of the squares you own ----
  const cityEl = $('city'), city = cityPanel($('cityBody'), {
    async buy(tile, quoted) {
      const got = await saveProgress(progress.buyTiles([tile], quoted), 'Map purchase');
      if (got?.cost) flash('Bought for $' + got.cost + ' · ' + squares.squares.length + ' squares of map', 'money');
    },
    travel(block) { // fast travel: the 2×2 block you own round that corner, built in place as a crossing is
      const b = tileBounds({ x: block.X, y: block.Y }), lat = +b.n.toFixed(4), lon = +b.w.toFixed(4); cityEl.close();
      if (regionAround(lat, lon).lat === region.lat && regionAround(lat, lon).lon === region.lon) { flash('You\'re here already'); return; }
      crossTo({ lat, lon, title: 'Driving to your squares', entry: { x: 0, z: 0, h: st.h }, need: 0, anywhere: true });
    }
  });
  function drawCity() {
    const i = levelOf(wallet.jobs), up = JOB_LEVELS[i + 1];
    city.draw({ wallet, level: 'Level ' + (i + 1) + ' · ' + JOB_LEVELS[i].name, toNext: up ? up.from - wallet.jobs : 0, stats: logStats(log, Date.now()), log,
      owned: squares, region, car: corner ? null : toLatLon(region, st.pos.x, st.pos.z), busy: !!delivery.target });
  }
  function applyProgress(state) {
    const paintChanged = state.garage.paint !== garage.paint, tyresChanged = state.garage.levels.tyres !== garage.levels.tyres;
    const mapChanged = state.wallet.cash !== wallet.cash || state.squares.squares.length !== squares.squares.length;
    ({ wallet, garage, squares, log, cars: ownedCars } = state);
    tuning = carTuning(garage);
    if (tyresChanged) grip = tuning.grip(groundOf(weatherOf()).grip);
    if (paintChanged) {
      repaint(CAR, tuning.paint); avoidMine();
      if (started && link && myDesign() !== joined) goOnline();
    }
    showWallet();
    if (garageEl.open) shop.draw(garage, wallet, ownedCars);
    if (cityEl.open) drawCity();
    if (mapChanged) boundary.refresh();
  }
  function showSaveStatus(message = '') {
    const note = [message, pendingPayment && !paying ? 'Use Start delivery (J) to retry your payment.' : '',
      progress.sessionOnly ? 'Browser storage is unavailable. Progress lasts for this drive.' : ''].filter(Boolean).join(' ');
    for (const el of document.querySelectorAll('[data-progress-status]')) {
      el.textContent = note; el.hidden = !note;
    }
  }
  async function refreshProgress() {
    let state;
    try { ({ state } = await progress.read()); }
    catch { showSaveStatus('Saved progress could not be read.'); return; }
    applyProgress(state);
  }
  async function saveProgress(action, label) {
    let result;
    try { result = await action; }
    catch { showSaveStatus(label + ' could not be saved.'); return null; }
    applyProgress(result.state);
    showSaveStatus(result.problem);
    if (result.problem) return null;
    changes?.postMessage('changed');
    return result;
  }
  function openCity() {
    if (paused()) return; clearKeys();
    cityEl.showModal(); drawCity(); cityEl.scrollTop = 0; refreshProgress(); // (drawn open: the map needs its size to place the squares) (focusing Back to driving scrolls to the bottom)
  }
  $('cityButton').onclick = () => { openCity(); $('cityButton').blur(); };
  function openGarage() { if (paused()) return; hint.garageSeen = true; clearKeys(); shop.draw(garage, wallet, ownedCars); garageT = 0; document.documentElement.classList.add('garage-open'); garageEl.showModal(); refreshProgress(); }
  garageEl.addEventListener('close', () => document.documentElement.classList.remove('garage-open')); // the HUD comes back
  $('garageButton').onclick = () => { openGarage(); $('garageButton').blur(); };
  let scraping = false; // sliding along something solid (car-fx sparks it)
  // just-in-time hints (hints.js): what the player is doing, and the ones already shown
  const hint = { t: 0, stuck: 0, offRoad: 0, idle: 0, since: 25, check: 0, garageSeen: false, shown: readShown(stored(LS_HINTS)) };
  const cheapest = () => Math.min(...[...Object.keys(UPGRADES), ...PAINTS.map(p => p[0])].map(i => price(garage, i)).filter(p => p > 0));
  function hints(dt, k, onHard) {
    Object.assign(hint, { t: hint.t + dt, since: hint.since + dt, stuck: k.up && Math.abs(st.v) < 0.5 ? hint.stuck + dt : 0, offRoad: onHard ? 0 : hint.offRoad + dt, idle: delivery.target ? 0 : hint.idle + dt });
    if ((hint.check += dt) < 1) return; hint.check = 0;
    const h = nextHint({ ...hint, dark: lowLight, headlights: head, job: !!delivery.target, jobs: wallet.jobs, cash: wallet.cash, cheapest: cheapest(), touch: document.documentElement.classList.contains('touch-ui') }, hint.shown, hint.since);
    if (h) { flash(h.text, '', 'hint'); hint.shown.push(h.id); keep(LS_HINTS, hint.shown); hint.since = 0; }
  }
  function update(dt, p) {
    raceTick(); // (countdown → racing at GO; the start line holds the car until then)
    const k = readKeys(keys, p), was = [st.pos.x, st.pos.z], ra = roadAt(st.pos.x, st.pos.z), onRoad = ra.drv && ra.de < 0.6, onHard = onRoad || (ra.any && ra.ae < 2.4) || (ra.drv && ra.de < 2.4) || !!areaAt(st.pos.x, st.pos.z, HARD);
    const surface = onRoad ? ra.drv.r.surface : ASPHALT, tyreGrip = grip * surface.grip;
    if (race?.phase === 'ready' || race?.phase === 'countdown') { k.up = k.dn = k.lf = k.rt = k.hb = false; k.steer = 0; k.thr = 0; k.brk = 0; st.v = 0; st.steer = 0; st.slip = 0; }
    const cargo = delivery.cargo; // a heavy load takes some of the engine and the brakes
    TUNE.power = 7.4 * tuning.power * SPEC.power * (cargo?.power ?? 1); TUNE.brake = tuning.brake * SPEC.brake * (cargo?.brake ?? 1);
    let contact = null; // what the move ran into first (blocked() also sets hitCar / hitPerson)
    // on a smooth road the engine pulls to the car's own rated top (SPEC.top, which TUNE.vtop clamps) with little aero
    // drag, so the spec sheet's top speed is true: ~95% of it flat out on the flat, the clamp itself downhill
    const s = step(st, k, dt, { vmax: onRoad ? SPEC.top : onHard ? 20 : 12, drag: onRoad ? surface.drag : onHard ? 0.02 : 0.7, air: onRoad ? 0.0002 : 0.0011, rough: !onHard, grip: tyreGrip, height: ground }, TUNE, (nx, nz, nh) => {
      const hit = blocked(nx, nz, nh) || (carY < Infinity && ground(nx, nz) < carY - 2.5 && 'post'); // (a deck's edge: its railing)
      if (hit && !contact) contact = { hit, other: hitCar, person: hitPerson };
      return !hit ? false : SOLID[hit] ? true : 'stop'; // solids can be glanced off; people and the area's edge stop the car
    });
    if (race?.phase === 'ready' || race?.phase === 'countdown') { st.v = 0; st.slip = 0; } // (the start line holds the car, even on a hill)
    carY = ground(st.pos.x, st.pos.z);
    if (race) {
      raceTick(); // finish after the move, then place the ghost and route arrows
      const replay = race.phase === 'racing' && soloGhost?.best ? ghostAt(soloGhost.best, race.timeAt()) : null;
      raceViewFor().update(st.pos.x, st.pos.z, dt, dim, race.phase, replay);
    }
    boundary.move(st.pos.x, st.pos.z, half); aheadOfEdge(); autoDip(dt);
    if (contact?.hit === 'person') { // they stumble out of the way; the car pulls up
      const { person } = contact, fresh = person.state !== 'stagger';
      people.bump(person, st.pos.x, st.pos.z); st.v *= 0.2; sound.impact(s.impact, 'person');
      if (fresh && s.impact > 2 && !delivery.knocked()) flash('Watch out!', 'bad');
    }
    else if (SOLID[contact?.hit]) {
      const imp = s.impact; if (s.blocked) st.v = -st.v * 0.25; // head-on: bounce back; glancing: the car slides along
      if (s.blocked || !scraping) { // a new hit (sliding along a wall doesn't count again every frame)
        shake = Math.min(1, imp / 20); sound.impact(imp, SOLID[contact.hit]); pad.crash(imp); carfx.spark(st, imp);
        if (contact.hit === 'traffic' && imp > 2 && !contact.other?.human) sound.honkAt(contact.other, ear); // and the other driver lets you know
        delivery.crash(imp, tuning.cushion);
      }
    }
    else if (contact) { st.v = 0; boundary.offer(contact.hit); } // the edge of the area
    if (parking) scoreParking(dt,contact);
    scraping = !!contact && !s.blocked && SOLID[contact.hit] && Math.abs(st.v) > 1;
    if (ranRed(graph.signals, was[0], was[1], st.pos.x, st.pos.z)) delivery.ranRed();
    if (!paused()) delivery.update(st.pos.x, st.pos.z, st.v, dt, dim, st.h);
    const ride = { hb: !paused() && k.hb, steer: st.steer, slip: st.slip, rough: !onHard, wet: ear.wet, snow: ear.snow, surface, grip: tyreGrip };
    sound.update(st.v, !paused() && k.up, !paused() && k.dn, ride, st); pad.feel(st.v, s.braking, ride); carfx.frame(dt, st, rig.wheels, ride, s.braking, scraping); if (!paused()) hints(dt, k, onHard);
    return s;
  }
  function glows(s) {
    const k = fx ? 0.5 : 1; // (with post-processing the bloom already glows; the sprites only help, and none by day)
    headGlow.opacity = head ? (lowLight ? 0.85 * k : fx ? 0 : 0.25) : 0; tailGlow.opacity = (s.braking ? (lowLight ? 0.9 : 0.4) : head && lowLight ? 0.35 : 0) * k;
  }
  const skyLook = new THREE.Vector3();
  function updateCam(dt, padState) {
    const glance = lookControl.update(dt, keys, padState);
    introT += dt; const flying = intro && introT < intro.seconds; // before the start: fly in, then circle the car (a slow frame slows the flight, never skips it)
    if (photo.update(camera)) { /* photo mode has the camera */ } else if (garageEl.open) cam.orbit(st, garageT += dt); // the showroom: the camera circles the car under the shop (a new paint shows on it at once)
    else if (started) cam.update(st, camMode, dt, occluded, glance); else cam.orbit(st, introT - (intro?.seconds ?? 0), flying ? intro.at(introT / intro.seconds) : undefined);
    fx?.speed(started && camMode === 0 && !photo.on ? st.v : 0); // (no speed blur over the dashboard)
    if (shake > 0.01) { camera.position.x += (Math.random() - 0.5) * shake * 0.25; camera.position.y += (Math.random() - 0.5) * shake * 0.2; shake *= Math.exp(-dt * 7); }
    sky.placeShadow(st.pos.x + Math.cos(st.h) * 45, st.pos.z - Math.sin(st.h) * 45); // the shadow box reaches further ahead of the car
    updateTrees(camera.position.x, camera.position.z); flow(paused() ? 0 : dt); // (the water and trees hold still with the game)
    sky.update(dt, camera.position, camera.getWorldDirection(skyLook)); reflectLamps(camera.position.x, camera.position.z); lampLight(st.pos.x, st.pos.z, dt); reflect();
  }

  // ---- HUD ----
  const makeMinimap = ({ polys, seas, rivers, blds, paths, roads, addressPoints }, half) => createMinimap($('minimap').querySelector('canvas'), document.createElement('canvas'), half,
    { polys, seas, rivers, buildings: blds, paths, roads, addressPoints });
  let drawMinimap = makeMinimap(active, half);
  const speedo = speedometer(), streetEl = $('street');
  speedo.el.style.display = 'none'; // (no dial over the loading card: it comes up with the rest of the HUD)
  const speedoSel = $('speedoSel');
  speedoSel.value = speedo.style;
  speedoSel.onchange = () => speedo.setStyle(speedoSel.value);
  let streetT = 0, shownStreet = null;
  function hud(s, dt) {
    const racing = race && race.phase !== 'finished', view = race ? raceViewFor() : null; // (a finished race leaves the minimap to the delivery)
    drawMinimap(st.pos.x, st.pos.z, st.h, racing ? view.target : delivery.target, cars, racing ? view.route : delivery.route);
    speedo.update(st, s); raceStatus(dt);
    if ((streetT -= dt) > 0) return; streetT = 0.25;
    const r = roadAt(st.pos.x, st.pos.z); let label = '';
    const seg = r.drv && r.de < 3 ? r.drv : r.any && r.ae < 1 ? r.any : null;
    if (seg) label = seg.r.name || TYPE_LABEL[seg.r.type] || 'Road';
    if (label !== shownStreet) { shownStreet = label; streetEl.style.opacity = 0; setTimeout(() => { streetEl.textContent = label; streetEl.style.opacity = label ? 1 : 0; }, 180); }
  }
  const shownName = placeName || (start && start.name) || placeLat.toFixed(4) + ', ' + placeLon.toFixed(4); // no address found: the street you start on
  $('place').textContent = shownName;
  const baseCredit = $('attrib').textContent;
  function showMapDetails(fallback, full) {
    const { roads, nB, trees } = active, owner = region;
    $('stats').textContent = roads.length.toLocaleString() + ' streets · ' + nB.toLocaleString() + ' buildings · ' + trees.length.toLocaleString() + ' trees'
      + (terrain.active ? '' : ' · elevation unavailable') + (fallback ? ' · simplified map' : '');
    $('terrainCredit').hidden = !terrain.active;
    $('attrib').textContent = baseCredit + (fallback ? ' · ' + FALLBACK_CREDIT : '');
    $('fullMap').hidden = true;
    full?.then(ok => {
      if (!ok || owner !== region) return;
      $('fullMap').hidden = false; flash('Full-detail map ready · U or the Full map button to switch', 'good');
    }, () => {});
  }
  showMapDetails(fallback, full);
  $('startPlace').textContent = shownName;
  if (!start) $('startNote').textContent = 'No drivable roads were found here. You can still drive on the ground, or press M to pick another place.';
  if (fallback) {
    $('startNote').textContent = ($('startNote').textContent + ' The OpenStreetMap servers are slow, so you start on a simplified map from OpenFreeMap: no roof shapes, walls, crossings or single trees. The full map keeps downloading, and you can switch to it when it arrives.').trim();
  }
  const toFullMap = () => { if (rebuilding || $('fullMap').hidden) return; if (delivery.target) { flash('Finish or cancel the delivery first', 'bad'); return; } visitArea({ lat: placeLat, lon: placeLon, name: placeName, entry: pose() }); };
  $('fullMap').onclick = () => { $('fullMap').blur(); toFullMap(); };

  let rebuilding = false, parked = null; // (crossing into the next region: the world is being replaced; parked: K's radio mode)
  const dialog = $('edgeDialog'), settings = $('settings'), paused = () => rebuilding || dialog.open || settings.open || driversEl.open || raceEl.open || garageEl.open || cityEl.open || photo.on || !!parked?.on;
  const sound = drivingAudio(carVoice(carId)), pad = gamepad(); // the engine sounds like the car's own: five cylinders, or a diesel's clatter
  const photo = photoMode(renderer.domElement, () => ({ x: st.pos.x, y: ground(st.pos.x, st.pos.z) + 0.8, z: st.pos.z }), () => started && !paused(), ground, on => sound.hold(on)); // P: still pictures, silently
  const lookControl = cameraLook(renderer.domElement, () => started && camMode !== 3 && !paused());
  const clearKeys = () => { for (const k in keys) keys[k] = false; };
  const pose = () => ({ x: st.pos.x, z: st.pos.z, h: st.h, camera: camMode, day: dayIdx, time: tSel, weather: wSel, headlights: head });
  // ---- races: shared A→B courses, the start line and the drivers racing them (race.js) ----
  let raceStatusClock = 0, soloGhost = null;
  const roadName = (x, z) => { const r = roadAt(x, z), seg = r.drv && r.de < 3 ? r.drv : r.any && r.ae < 1 ? r.any : null; return seg?.r.name || ''; };
  function coursesHere() { // the area's own three sprints: planned once per region, with the region's seed
    if (raceCourseMap === active && raceCourses) return raceCourses;
    raceCourseMap = active;
    try {
      const stops = deliveryNetwork(active.graph, active.furnitureHit);
      raceCourses = planRaces(stops, (a, b, h) => routeTo(active.graph, a.x, a.z, h, b.x, b.z), { seed: seedOf(region.lat, region.lon), count: 3 });
    } catch (e) { console.warn('Race planning failed', e); raceCourses = []; }
    return raceCourses;
  }
  function raceViewFor() { // the lines and arrows belong to the region's world
    if (!raceView || raceViewMap !== active) { raceView = raceHud(active.world, (x, z) => active.driveHeight(x, z)); raceViewMap = active; }
    return raceView;
  }
  function customCourse() {
    const { a, b } = raceCustom;
    if (!a || !b) return null;
    const way = routeTo(graph, a.x, a.z, a.h, b.x, b.z);
    if (!way || way.len < 50) return null;
    const hA = Math.atan2(-(way.pts[1][1] - way.pts[0][1]), way.pts[1][0] - way.pts[0][0]);
    const hB = Math.atan2(-(way.pts.at(-1)[1] - way.pts.at(-2)[1]), way.pts.at(-1)[0] - way.pts.at(-2)[0]);
    return {
      id: courseId(a, b), a: { ...a, h: hA }, b: { ...b, h: hB }, route: way, metres: way.len, custom: true,
      from: a.name || 'Start', to: b.name || 'Finish', name: b.name ? 'To ' + b.name : 'Your A to B'
    };
  }
  function raceStandings() {
    if (!race) return [];
    const heat = session.heat;
    if (!heat) return [{ name: 'You', me: true, along: progressOn(race.course, st.pos.x, st.pos.z).along, done: !!race.result, time: race.result?.time }];
    const rows = heat.racers.map(r => {
      const me = r.id === link.id;
      const car = me ? st.pos : drivers.find(d => d.networkId === r.id);
      return { ...r, me, name: me ? 'You' : r.name, done: r.finishMs !== null,
        time: r.finishMs === null ? null : r.finishMs / 1000,
        along: car ? progressOn(race.course, car.x, car.z).along : null };
    });
    return rows.sort((a,b) => Number(b.done) - Number(a.done) ||
      (a.done ? a.time - b.time : Number(a.left) - Number(b.left) || (b.along ?? -1) - (a.along ?? -1)) || a.id - b.id);
  }
  function placeOnGrid(course, slot) {
    let p = gridSlot(course, slot);
    // A tight bend or a parked car can block a slot. Try the same slot farther back.
    for (let row = 1; row <= 3 && stuck(p.x, p.z, p.h); row++) p = gridSlot(course, slot + 6 * row);
    traffic.clear(p.x, p.z, 14); people.clear(p.x, p.z, 10);
    place(p.x, p.z, p.h);
  }
  function applyHeat(heat, previous) {
    if (!race) { session.leave(); return; }
    const me = heat.racers.find(r => r.id === link.id);
    if (!me || me.left) { leaveRace(true); return; }
    if (!previous || previous.round !== heat.round) {
      race = createRace(race.course, { shared: true });
      raceRecorded = false;
      raceUi.hide();
      raceViewFor().show(race.course);
      placeOnGrid(race.course, me.slot);
    }
    if (heat.startAt !== null && race.schedule(link.localRaceTime(heat.startAt))) {
      clearKeys();
      flash('Race countdown started', 'gold', 'race');
    }
    if (me.finishMs !== null && race.finish(me.finishMs / 1000)) finishRace();
    raceStatus(1);
    if (raceEl.open) drawRace();
  }
  function hostRace() {
    if (race?.phase !== 'ready' || awaitingInvite || !link?.raceCapable) return;
    const gate = sharedGate(finishGate(race.course), (x,z) => {
      const ll = toLatLon(region, x, z);
      return toShared(ll.lat, ll.lon);
    });
    if (!session.enter({ op: 'create', gate })) flash('Could not open a heat. Try again.', 'bad');
    drawRace();
  }
  function tryInvite() {
    if (!race || !awaitingInvite || linkState === 'connecting' || linkState === 'offline') return;
    const key = awaitingInvite;
    awaitingInvite = null;
    if (!link?.raceCapable || !session.enter({ op: 'join', heat: key })) {
      flash('Shared racing is unavailable. This course is ready to drive solo.', 'bad', 'race');
    }
    raceStatus(1);
    if (raceEl.open) drawRace();
  }
  function finishRace() {
    raceRecorded = true;
    const area = areaKey(region.lat, region.lon), saved = withBest(raceBests, area, race.course, race.result.time);
    raceBests = saved.bests; keep(LS_RACE, raceBests);
    const board = raceStandings(), rank = board.findIndex(r => r.me) + 1;
    if (soloGhost && !race.shared) soloGhost.splits = soloSplits(race.result.time, soloGhost.recorder.split, soloGhost.best);
    raceUi.showResult({ splits: soloGhost?.splits, time: race.result.time, best: saved.best, improved: saved.improved, rank: board.every(r => r.done || r.left) ? rank : 0, total: board.length });
    sound.chime('level');
    raceViewFor().clear(); // the lines go, the car drives on (the race stays on the board until left)
    const ghostNote = soloGhost?.improved ? (soloGhost.best ? ' · ghost updated' : ' · ghost ready for rematch') : '';
    flash('Finished · ' + formatTime(race.result.time) + (saved.improved ? ' · best time!' : '') + ghostNote, 'gold', 'race');
    if (raceEl.open) drawRace();
  }
  function startCountdown() {
    if (!race || race.phase !== 'ready') return;
    if (awaitingInvite || session.pending) return;
    if (session.heat) {
      if (session.heat.host === link.id && !session.action('start')) flash('Could not send the start. Try again.', 'bad');
      return;
    }
    if (raceEl.open) raceEl.close();
    clearKeys();
    if (race.start()) {
      const key = ghostKey(areaKey(region.lat, region.lon), race.course);
      soloGhost = { key, best: loadGhost(key), recorder: ghostRecorder(race.course) };
      soloGhost.recorder.sample(0, st.pos.x, st.pos.z, ground(st.pos.x, st.pos.z), st.h);
      raceStatus(1); flash(soloGhost.best ? 'Race starts in 3… · Solo best ghost' : 'Race starts in 3…', 'gold', 'race');
    }
  }
  function raceTick() {
    if (!race) return;
    const now = raceNow();
    const before = race.phase, phase = race.update(now, st.pos.x, st.pos.z);
    if (before === 'countdown' && phase === 'racing') { flash('GO!', 'gold', 'race'); sound.chime('coin'); }
    if (soloGhost && !race.shared && (phase === 'racing' || (phase === 'finished' && !raceRecorded))) {
      const { key, best, recorder } = soloGhost, time = race.timeAt(now);
      const beforeSplit = recorder.split;
      const y = Number.isFinite(carY) ? carY : ground(st.pos.x, st.pos.z);
      const run = recorder.sample(time, st.pos.x, st.pos.z, y, st.h, race.result?.time);
      if (beforeSplit === null && recorder.split !== null && best?.split != null) {
        const gap = recorder.split - best.split;
        const label = Math.abs(gap) < 0.05 ? 'Level with ghost' : Math.abs(gap).toFixed(1) + ' s ' + (gap < 0 ? 'ahead' : 'behind');
        flash('Halfway · ' + label, gap <= 0 ? 'good' : '', 'race-split');
      }
      if (run) soloGhost.improved = saveGhost(key, run);
    }
    if (phase === 'finished' && !raceRecorded) finishRace();
  }
  function raceStatus(dt) {
    $('actions').classList.toggle('in-race', !!race); // (the race's own button and card replace Start delivery)
    if (!race) { $('raceStatus').hidden = true; $('raceStartButton').hidden = true; return; }
    if ((raceStatusClock -= dt) > 0) return; raceStatusClock = 0.08;
    const board = raceStandings(), rank = board.findIndex(r => r.me) + 1, total = board.length, area = areaKey(region.lat, region.lon), waiting = awaitingInvite || session.pending || (session.heat && session.heat.host !== link?.id);
    let stage, detail;
    if (race.phase === 'ready') {
      stage = 'Ready';
      detail = (awaitingInvite || session.pending ? 'Joining the heat…' : waiting ? 'Waiting for the host' : 'Start when you are ready') + (total > 1 ? ' · ' + total + ' racers' : '');
    } else if (race.phase === 'countdown') { stage = 'Start in ' + Math.ceil(race.remainingAt()); detail = race.course.name; }
    else if (race.phase === 'racing') {
      const left = Math.max(0, Math.round(race.course.metres - progressOn(race.course, st.pos.x, st.pos.z).along));
      stage = formatTime(race.timeAt()); detail = (total > 1 && board.every(r => r.done || r.left || r.along !== null) ? 'P' + rank + ' of ' + total + ' · ' : '') + left + ' m to go';
    } else {
      stage = 'Finished · ' + formatTime(race.result.time); detail = (total > 1 ? 'P' + rank + ' of ' + total + ' · ' : '') + 'best ' + formatTime(bestOf(raceBests, area, race.course) ?? race.result.time);
    }
    $('raceStage').textContent = stage; $('raceDetail').textContent = detail; $('raceStatus').hidden = false;
    $('raceStartButton').hidden = race.phase !== 'ready' || !!waiting;
    $('raceStartLabel').textContent = 'Start race';
  }
  function clearInviteParams() {
    const url = new URL(location.href);
    if (!url.searchParams.has('race') && !url.searchParams.has('host')) return;
    url.searchParams.delete('race'); url.searchParams.delete('host'); url.searchParams.delete('heat');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }
  function startRace(course, invited = false) {
    if (!course) return;
    leaveParking();
    if (!invited) clearInviteParams(); // (a new race, not the one in an old link)
    if (delivery.target) { delivery.toggle(st.pos.x, st.pos.z, st.h); flash('Delivery cancelled for the race', ''); }
    clearKeys();
    raceUi.hide();
    soloGhost = null;
    race = createRace(course);
    raceRecorded = false;
    raceViewFor().show(course);
    placeOnGrid(course, 0);
    if (!started) begin(false);
    raceStatus(1);
    if (raceEl.open) drawRace(); // (picking a course from the panel lands on its ready screen)
    if (invited && inviteHeat) {
      awaitingInvite = inviteHeat;
      raceStatus(1);
      tryInvite();
    } else flash(invited ? 'Course invite opened for a solo run' : 'Race ready', 'good', 'race');
  }
  function leaveRace(silent) {
    if (!race) return;
    awaitingInvite = null;
    session.leave();
    clearInviteParams();
    soloGhost = null; race = null; raceRecorded = false;
    raceView?.clear(); raceUi.hide();
    $('raceStatus').hidden = true; $('raceStartButton').hidden = true;
    if (!silent) flash('Race left');
    if (raceEl.open) drawRace();
  }
  function copyRaceInvite() {
    if (!race || !session.heat) return;
    copyText(inviteUrl(location.href, race.course, username, session.heat.heat), 'Race invite copied', 'invite');
  }
  const raceUi = racePanel($('raceBody'), {
    start: i => { const c = coursesHere()[i]; if (c) startRace(c); },
    custom: () => { if (raceCustom.course) startRace(raceCustom.course); },
    setStart: () => {
      raceCustom.a = { x: st.pos.x, z: st.pos.z, h: st.h, name: roadName(st.pos.x, st.pos.z) };
      raceCustom.course = customCourse();
      flash(raceCustom.course ? 'Start set · now set the finish' : 'Start set · drive to a road and set the finish', 'good');
      drawRace();
    },
    setFinish: () => {
      raceCustom.b = { x: st.pos.x, z: st.pos.z, h: st.h, name: roadName(st.pos.x, st.pos.z) };
      raceCustom.course = customCourse();
      flash(raceCustom.course ? 'Finish set · ' + Math.round(raceCustom.course.metres) + ' m by road' : 'No road route between those two points', raceCustom.course ? 'good' : 'bad');
      drawRace();
    },
    leave: () => { leaveRace(); drawRace(); },
    again: () => {
      if (session.heat) {
        if (!session.action('rematch')) flash('Could not send your rematch vote', 'bad');
      } else if (race) startRace(race.course);
    },
    host: hostRace,
    solo: () => { awaitingInvite = null; session.leave(); clearInviteParams(); startCountdown(); },
    go: startCountdown,
    invite: copyRaceInvite
  });
  function drawRace() {
    const racers = raceStandings();
    if (race?.phase === 'ready') {
      racers.sort((a, b) => a.slot - b.slot);
      for (const racer of racers) {
        if (racer.me) {
          racer.carId = carId;
          racer.engineBonus = Math.round((tuning.power - 1) * 100);
        } else {
          const design = remote.designFor(racer.id);
          if (design !== undefined) racer.carId = CARS[lookOf(design).type]?.id;
        }
      }
    }
    raceUi.draw({
      courses: coursesHere(), bests: raceBests, area: areaKey(region.lat, region.lon), custom: raceCustom, racers,
      race: race && { course: race.course, phase: race.phase, remaining: race.remainingAt(), time: race.timeAt(), result: race.result, splits: soloGhost?.splits, shared: !!session.heat, canHost: !!link?.raceCapable,
        isHost: session.heat?.host === link?.id, pending: !!awaitingInvite || session.pending }
    });
  }
  function openRace() { if (paused()) return; if (pendingPayment) collectPayment(); clearKeys(); drawRace(); raceEl.showModal(); }
  $('raceButton').onclick = () => { openRace(); $('raceButton').blur(); };
  $('raceStartButton').onclick = () => { startCountdown(); $('raceStartButton').blur(); };
  // Within 150 m of the edge the next region's squares download meanwhile (once each), so crossing needs no wait
  const readyTo = new Set(), asked = new Set();
  function aheadOfEdge() {
    if (corner || Math.max(Math.abs(st.pos.x), Math.abs(st.pos.z)) < half - 150) return;
    const next = nextArea(region, { x: st.pos.x, z: st.pos.z }), key = next && next.lat + ',' + next.lon;
    if (!next || asked.has(key)) return; asked.add(key);
    fetchTiles(regionAround(next.lat, next.lon)).then(ok => { if (ok) readyTo.add(key); }, () => {});
  }
  // Crossing an edge builds the next region in place, behind the loading view: no reload, so the car, the radio, the
  // sounds, the time and the weather carry on. The old region's group is taken out and its GPU memory freed; the
  // address and the history follow, so a reload comes back here. A delivery doesn't survive the crossing.
  async function crossTo(t) {
    if (rebuilding) return;
    rebuilding = true;
    let arrived = false;
    try {
      clearKeys(); if (dialog.open) dialog.close();
      const next = regionAround(t.lat, t.lon), e = t.entry;
      if (!(await haveTiles(next.tiles))) startCooldown();
      $('loadTitle').textContent = t.title ?? 'Continuing ' + t.direction;
      $('loadPlace').textContent = t.lat.toFixed(4) + ', ' + t.lon.toFixed(4); load.style.display = 'flex';
      const t0 = performance.now(); showCity = () => { const a = 0.6 + (performance.now() - t0) / 9000; camera.position.set(Math.cos(a) * 280, 200, Math.sin(a) * 280); camera.lookAt(0, 0, 0); draw(); };
      await say('Checking for a saved map…');
      const got = await loadArea(next, say);
      if (!got.data) throw got.err ?? new Error('No map data available');
      const nextTerrain = await loadTerrain(next.lat, next.lon, undefined, undefined, next.half + 140);
      const ready = await replaceRegion(scene, world, new THREE.Group(), async group => {
        const map = await buildRegion(group, got.data, next, nextTerrain);
        avoidMine(map);
        map.traffic.setLevel(+trafficSel.value, e.x, e.z); map.people.setLevel(+peopleSel.value, e.x, e.z);
        // The previous region's remote-car positions are in a different local frame.
        const lane = (t.anywhere || blocked(e.x, e.z, e.h, map, next.half, [])) &&
          laneSpawn(map.layout.spawnSegments, e.x, e.z, e.h, next.half, (x, z, h) => stuck(x, z, h, map));
        return { map, lane, delivery: makeDelivery(map), drawMinimap: makeMinimap(map, next.half) };
      });
      leaveParking();
      useRegion(ready.map); region = next; half = next.half; lat0 = next.lat; lon0 = next.lon; terrain = nextTerrain;
      placeLat = t.lat; placeLon = t.lon; placeName = ''; skyline = null; delivery = ready.delivery; drawMinimap = ready.drawMinimap;
      // A race belongs to the area it was planned in: crossing ends it, and the next area gets its own courses.
      leaveRace(true); raceCourses = null; raceCourseMap = null; raceView = null; raceViewMap = null;
      raceCustom = { a: null, b: null, course: null }; $('raceStatus').hidden = true; $('raceStartButton').hidden = true;
      drivers = []; driverBodies = []; solid = []; cars = traffic.cars; updateDrivers();
      const v = st.v, spawn = ready.lane || e;
      place(spawn.x, spawn.z, spawn.h); if (!ready.lane) st.v = v;
      arrived = true;
      // The new job starts idle, including when the old area's job was in progress.
      $('jobStatus').hidden = true; $('jobButton').classList.remove('on-job'); $('jobButton').querySelector('[data-label]').textContent = 'Start delivery';
      $('place').textContent = ready.lane?.name || $('loadPlace').textContent;
      showMapDetails(got.fallback, got.full);
      applyTime(); asked.clear(); readyTo.clear();
      history.replaceState({ ...history.state, visit: { lat: placeLat, lon: placeLon, entry: pose() } }, '', '#' + placeLat.toFixed(4) + ',' + placeLon.toFixed(4) + '|');
      addSkyline(Q.skyline ? fetchSkyline(lat0, lon0, Q.skyline.radius, fetch).catch(() => null) : null);
      showCity = null; await say('Warming up…'); cam.update(st, camMode, 0, occluded); await warmUp();
      if (got.fallback) flash('Simplified map for now: the full map is still downloading', '');
    } catch (error) {
      if (!arrived) boundary.refresh();
      flash((arrived ? 'Area loaded with a display problem' : 'The next area could not be loaded') + (error?.message ? ' (' + error.message + ')' : ''), 'bad');
    } finally {
      showCity = null; load.style.display = 'none'; rebuilding = false; last = performance.now();
    }
  }
  const boundary = edgePrompt({
    dialog, title: $('edgeTitle'), detail: $('edgeDetail'), proceed: $('edgeContinue'), stay: $('edgeStay'),
    destination(direction) {
      clearKeys();
      const next = nextArea(region, pose()), need = next && missing(squares, regionAround(next.lat, next.lon).tiles).length;
      return next && { ...next, direction, need, cost: priceOf(squares, need), each: pricesOf(squares, need), from: { lat: placeLat, lon: placeLon, name: placeName, entry: pose() } };
    },
    describe: t => !t.need ? null : { // the squares ahead aren't yours: for sale
      title: (t.need === 1 ? 'A square' : t.need + ' squares') + ' of map to the ' + t.direction + ' for sale',
      detail: (t.need === 1 ? 'It costs $' + t.cost : 'They cost $' + t.cost + ': $' + t.each.join(' + $') + ', each square 15% dearer than the one before') + '. ' +
        (t.cost <= wallet.cash ? 'You have $' + wallet.cash + '. Buy and drive on; squares you own stay yours.' : 'You have $' + wallet.cash + ': $' + (t.cost - wallet.cash) + ' more from deliveries (J) and ' + (t.need === 1 ? 'it\'s' : 'they\'re') + ' yours.'),
      label: 'Buy for $' + t.cost, enabled: t.cost <= wallet.cash },
    departureNote: () => delivery.target ? ' Leaving this area ends your delivery.' : '',
    onOffer: refreshProgress,
    depart: async t => {
      const got = await saveProgress(progress.buyTiles(regionAround(t.lat, t.lon).tiles, t.cost), 'Map purchase');
      if (!got) return false; // reprice the offer and leave the drive in place
      if (got.cost) flash('Bought for $' + got.cost + ' · ' + squares.squares.length + ' squares of map', 'money');
      if (dialog.open) await crossTo(t);
    }, ready: t => readyTo.has(t.lat + ',' + t.lon)
  });
  if (visit?.from) history.replaceState({ ...history.state, visit: { lat: placeLat, lon: placeLon, entry } }, '');
  let changes = null;
  if (!progress.sessionOnly) {
    // Notifications only invalidate the view. Prices and balances always come from the transaction.
    try { changes = new BroadcastChannel('sedan-player-progress'); } catch {}
    if (changes) { changes.onmessage = refreshProgress; changes.postMessage('changed'); }
    window.addEventListener('focus', refreshProgress);
    refreshProgress();
  }
  showSaveStatus();
  // The car's lamps change which shader programs every lit material needs (three.js counts only visible lights), so
  // compile them for each lamp state now: H and N then switch programs instead of stalling a drive to compile them.
  async function addSkyline(tiles) { // the far skyline: built now if its tiles are in within 1.5 s (the flight in shows it), else when they come
    if (!tiles) return; const into = world;
    const add = b => { if (!b || into !== world) return; const taken = (x, z) => (Math.abs(x) < half && Math.abs(z) < half) || inBuilding(x, z, 1); // (the map's own buildings reach past the square)
      skyline = farSkyline(world, planSkyline(b, { ...Q.skyline, taken }), driveHeight); applyTime(); };
    const now = await Promise.race([tiles, new Promise(r => setTimeout(() => r('late'), 1500))]);
    if (now === 'late') tiles.then(add); else add(now);
  }
  await addSkyline(skyTiles);
  if (!entry && !invitePending) intro = flyover({ x: st.pos.x, z: st.pos.z, h: st.h, y: driveHeight(st.pos.x, st.pos.z) }, orbitPose(st, 0, driveHeight), pickLandmark(blds, st.pos.x, st.pos.z, driveHeight), (x, z, y) => inBuilding(x, z, y - driveHeight(x, z)));
  if (intro) cam.orbit(st, 0, intro.at(0)); // (so the warm-up draws the city from where the flight starts, and it is ready when it does)
  async function warmUp() {
    const was = [head, night];
    try {
      for (const [h, n] of [[false, false], [true, false], [true, true]]) {
        head = h; night = n; setLights();
        renderer.setRenderTarget(fx?.target ?? null);
        await renderer.compileAsync(scene, camera).catch(() => {});
        renderer.setRenderTarget(null);
        draw(); // shadow-map programs are made by drawing
      }
    } finally {
      renderer.setRenderTarget(null);
      [head, night] = was; setLights();
    }
  }
  showCity = null; await say('Warming up…'); // (from here the warm-up draws from where the flight in starts)
  await warmUp();
  load.style.display = 'none'; introT = 0;
  $('hud').style.display = 'block';
  speedo.el.style.display = '';
  const startEl = $('start'); startEl.style.display = 'flex';
  const touch = () => touchControls([['Lights', 'KeyH'], ['Time', 'KeyT'], ['Weather', 'KeyE'], ['Settings', 'Escape'], ['Drivers', 'KeyO'], ['Race', 'KeyF'], ['Garage', 'KeyG'], ['City', 'KeyL'], ['Camera', 'KeyC'], ['Photo', 'KeyP'], ['Horn', 'KeyB'], ['Radio', 'KeyQ'], ['Park', 'KeyK'], ['Sound', 'KeyV'], ['Reset', 'KeyR']]);
  const rHud = radioHud({ topOffset: 18, touchTopOffset: 12, label: 'Nearby stations', visible: false });
  const tune = radio(rHud, () => stationsNear(lat0, lon0, fetch), sound.tuningStatic, { volume: stored(LS_RADIO_VOL), onVolume: v => keep(LS_RADIO_VOL, v) });
  rHud.bind(tune, () => sound.activate());
  function begin(fromGesture = true) {
    if (fromGesture) sound.activate();
    if (started) return; started = true; startEl.style.display = 'none'; goOnline();
    rHud.setVisible(true);
    touch();
  }
  startEl.addEventListener('click', () => begin(true));
  if (entry || new URLSearchParams(location.search).get('autostart') === '1') begin(false);
  if (invitePending) { // a race link: join the host's course, on its start line, waiting (or ready to follow them)
    raceCustom = {
      a: { ...inviteCourse.a, name: roadName(inviteCourse.a.x, inviteCourse.a.z) },
      b: { ...inviteCourse.b, name: roadName(inviteCourse.b.x, inviteCourse.b.z) }, course: null
    };
    raceCustom.course = customCourse();
    if (raceCustom.course) { if (!started) begin(false); startRace(raceCustom.course, true); }
    else flash('That race invite does not fit the streets here', 'bad');
  }
  $('changePlace').addEventListener('click', backToMap);
  hudMenu($('menuButton'), $('menuPanel'), $('actions'));
  addEventListener('keydown', e => {
    if (e.isTrusted || navigator.userActivation?.isActive) sound.activate(); // touch controls dispatch keys during the tap
    if (e.code === 'KeyO' && !e.repeat && driversEl.open && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '')) { e.preventDefault(); driversEl.close(); return; } // (O closes it again, unless you're typing a name)
    if (paused()) return; // a dialog has the keys (Esc closes the settings again)
    if (e.code === 'Escape') { e.preventDefault(); clearKeys(); settings.showModal(); return; } // preventDefault: the same press would close it again
    if (e.code === 'KeyG' && !e.repeat) { e.preventDefault(); openGarage(); return; }
    if (e.code === 'KeyL' && !e.repeat) { e.preventDefault(); openCity(); return; }
    if (e.code === 'KeyF' && !e.repeat) { e.preventDefault(); openRace(); return; }
    if ([$('jobButton'),$('parkingButton'),$('leaveParking')].includes(e.target) && ['Space','Enter'].includes(e.code)) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyM') { backToMap(); return; }
    if (e.code === 'KeyU' && !e.repeat) { toFullMap(); return; }
    if (e.code === 'KeyO' && !e.repeat) { e.preventDefault(); openDrivers(); return; }
    if (!e.repeat) begin(false);
    if (e.code === 'KeyK' && !e.repeat) { e.preventDefault(); enterPark(); return; }
    if (e.code === 'KeyB') sound.horn(true);
    keys[e.code] = true; if (e.repeat) return;
    if (e.code === 'KeyJ') toggleDelivery();
    if (e.code === 'KeyI') startParking();
    if (e.code === 'KeyH') { head = !head; setLights(); }
    if (e.code === 'KeyN') { tSel = tSel === NIGHT ? dayIdx : NIGHT; applyTime(true); }
    if (e.code === 'KeyT') { tSel = nextChoice(tSel, TIMES.length); applyTime(true); }
    if (e.code === 'KeyE') { wSel = nextChoice(wSel, WEATHERS.length); applyTime(true); }
    if (e.code === 'KeyC') { lookControl.reset(); camMode = nextCamera(camMode, !CAR.noInside); flash(CAMERAS[camMode] + ' camera', '', 'camera'); }
    if (e.code === 'KeyV') flash(sound.toggleMute() ? 'Driving sounds off' : 'Driving sounds on', '', 'sound');
    if (e.code === 'KeyQ') tune(e.shiftKey ? -1 : 1);
    if (e.code === 'KeyR') { const s = laneSpawn(layout.spawnSegments, st.pos.x, st.pos.z, st.h, half, stuck); if (s) { leaveParking(); if (race) leaveRace(true); traffic.clear(s.x, s.z, 8); people.clear(s.x, s.z, 6); place(s.x, s.z, s.h); } }
  });
  addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyB') sound.horn(false); });
  addEventListener('blur', () => { clearKeys(); sound.horn(false); });
  addEventListener('resize', () => { fit(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  let last = performance.now(), lastS = { braking: false, reversing: false }, stopLoop = null, driversTick = 0;
  // Parked radio mode: the car stops, the city and the engine hold still, the render loop stops, and a big radio panel
  // takes the screen. The radio stream keeps playing and can be tuned there; leaving restarts the loop.
  parked = parkedMode({
    tune, place: () => $('place').textContent || shownName, clock: () => $('tod').textContent,
    can: () => started && !paused(),
    onEnter: () => {
      rHud.setVisible(false); sound.park(true);
      syncCar(rig, st, { braking: false, reversing: false }, head, ground);
      updateCam(0); draw(); stopLoop?.();
    },
    onLeave: () => {
      rHud.setVisible(started); sound.park(false);
      last = performance.now(); stopLoop = startRenderLoop(renderer, tick, softwareGl);
    }
  });
  function enterPark() {
    if (!started || parked.on || paused()) return;
    clearKeys(); st.v = 0; st.steer = 0; st.slip = 0; st.roll = 0; st.pitch = 0; slowing = false;
    parked.enter();
  }
  $('parkButton').onclick = () => { enterPark(); $('parkButton').blur(); };
  // Other drivers: the panel's dot and count live on the HUD button; O (or the button, or Settings) opens it.
  function openDrivers() { if (paused()) return; clearKeys(); driversEl.showModal(); updateDrivers(); }
  $('driversButton').onclick = () => { openDrivers(); $('driversButton').blur(); };
  $('openDrivers').onclick = () => { settings.close(); openDrivers(); };
  const perf = perfHud(renderer, () => {
    const ll = toLatLon(region, st.pos.x, st.pos.z); // current place, for the debug readout
    return Q.name + ' · pixel ratio ' + renderer.getPixelRatio().toFixed(2) + ' · lat ' + ll.lat.toFixed(6) + ' · long ' + ll.lon.toFixed(6);
  }, stored(LS_PERF) === true);
  const perfChk = $('perfChk'), keepPerf = on => { perfChk.checked = on; keep(LS_PERF, on); };
  perfChk.checked = perf.isOn(); perfChk.onchange = () => { perf.show(perfChk.checked); keepPerf(perfChk.checked); }; perf.onToggle(keepPerf);
  function tick(now) {
    const t0 = performance.now(), lap = perf.lap; perf.begin();
    if (parked.on) { last = now; return; } // (the loop is stopped while parked; this is only a safety net)
    if (rebuilding) { last = now; return; } // (crossTo is replacing the world; its loading view draws meanwhile)
    if (document.hasFocus()) resTick(now - last); /* (an unfocused window may be held at 30 fps: not a slow GPU) */ const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (race?.shared && race.phase === 'countdown' && raceNow() >= race.startAt && raceEl.open) {
      raceEl.close();
      clearKeys();
    }
    const p = pad.poll(); if (p?.thr && !started && !paused()) begin(false); // (its buttons start the game through their keys)
    if (started && !paused()) lastS = update(dt, p);
    slowing = started && !!lastS.braking; // (for the other players: our brake lights)
    lap('drive');
    if (!paused()) {
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      Object.assign(me, { x: st.pos.x, z: st.pos.z, h: st.h, v: st.v });
      people.step(dt, me, cars, graph.signals); lap('people'); traffic.step(dt, me, driverBodies.length ? people.crossing.concat(driverBodies) : people.crossing); lap('traffic'); // (traffic keeps from the people in the road, and from other players)
    }
    if (safe('other drivers', () => (otherDrivers(now / 1000), true)) === undefined) { drivers = []; driverBodies = []; solid = []; cars = traffic.cars; } // (what they send must never stop the game)
    if (driversEl.open && now - driversTick > 400) { driversTick = now; driversUi.draw(driversView()); } // (the panel's distances keep up while the game is paused)
    if (raceEl.open && race && now - racePanelAt > 500) { racePanelAt = now; drawRace(); } // (friends arriving at the line show up while the host waits)
    trafficView.sync(traffic.cars, dim, camera.position); lightsView.sync(dim);
    safe('other drivers’ cars', () => { const real = realCars(drivers, dim, camera.position, lookFor); onlineView.sync(real.size ? drivers.filter(c => !real.has(c)) : drivers, dim, camera.position); }); // (the nearest as they are, the rest as stand-ins)
    reflectTraffic(dim, () => roadLights(cars, graph.signals, camera.position.x, camera.position.z, 8, driveHeight)); figures.sync(people.people); lap('sync');
    camera.getWorldDirection(look); const flat = Math.hypot(look.x, look.z) || 1;
    Object.assign(ear, { x: camera.position.x, z: camera.position.z, fx: look.x / flat, fz: look.z / flat, vx: Math.cos(st.h) * st.v, vz: -Math.sin(st.h) * st.v });
    safe('traffic sounds', () => sound.traffic(cars, ear)); lap('sound');
    syncCar(rig, st, lastS, head, ground); glows(lastS); updateCam(dt, p); lap('camera'); hud(lastS, dt); lap('hud');
    draw(); photo.shot(); lap('render'); perf(t0);
  }
  stopLoop = startRenderLoop(renderer, tick, softwareGl);
}
