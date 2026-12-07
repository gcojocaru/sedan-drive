// Other players on the real-map page (drive-map.js), wired to the game: our pose goes out in the shared frame
// (multiplayer.js carLink), theirs come back into this region's (remoteCars), as cars to draw (the nearest with their
// full model, player-cars.js) and bodies to crash into; and the Drivers panel (drivers-panel.js): on/off, name, who's
// nearby, an invite link, and the dot and count on its HUD button.
// c: what it needs from the game, read when used (getters for what changes: the region, the car's level, traffic…).
// → net: { drivers, bodies, solid, cars, link, linkState, username, bumped, slowing, remote, frame(t), clear(),
// goOnline(), update(), redraw(), sync(dim, eye), rename(name), repaint(), copyText(text, message, key) }
import * as THREE from 'three';
import { carLink, remoteCars, toShared, fromShared, yawQuat, designOf, lookOf, validUsername, BRAKING, raceFlags } from './multiplayer.js';
import { driversPanel } from './drivers-panel.js';
import { playerCars } from './player-cars.js';
import { CARS, carType, colourOf, loadCar } from './car-catalog.js';
import { PAINTS } from './garage.js';
import { bodyHit } from './drive-core.js';
import { carAt } from './traffic.js';
import { raceNow } from './race.js';
import { toLatLon, toLocal } from './area-tiles.js';
import { DRIVERS } from './region-build.js';
import { stored, keep } from './storage.js';

const $ = id => document.getElementById(id);
const LS_ONLINE = 'sedan-map-online-v1'; // whether other players' cars show (true when unset)

export function otherDrivers(c) {
  const { st, body, flash, progress, saveProgress } = c, driversEl = $('drivers');
  let sent = null, joined = -1, online = stored(LS_ONLINE) !== false, saidOnline = false; // (joined: the design we joined with)
  const net = { drivers: [], bodies: [], solid: [], cars: [], link: null, linkState: 'off', username: progress.initial.name, bumped: [], slowing: false, remote: remoteCars() }; // (the name is in the save: player-progress.js)
  const myDesign = () => designOf(carType(c.carId), PAINTS.findIndex(p => p[0] === c.garage.paint)); // our car and its paint, for the others
  const lookFor = car => car.look ??= (L => { const hex = PAINTS[L.paint]?.[2] ?? null; return { type: L.type, hex, color: new THREE.Color(hex ?? colourOf(L.type)) }; })(lookOf(car.design));
  const realCars = playerCars(c.scene, type => loadCar(CARS[type]?.id ?? 'sedan'), { max: () => c.softwareGl ? 0 : Math.max(c.Q.players, c.races.race ? 4 : 0), height: (x, z, y) => c.driveHeight(x, z, y) }); // drivers: the other players here now (solid: those to crash into); cars: traffic and them
  const myFlags = () => (net.slowing ? BRAKING : 0) | (c.races.race ? raceFlags(c.races.race.course.id, c.races.race.started) : 0);
  const myState = () => { // (while the next region is built the car has no place in either: the last one sent stands)
    if (c.rebuilding) return sent && { ...sent, velocity: [0, 0, 0], flags: myFlags() };
    const { x, z } = st.pos, ll = toLatLon(c.region, x, z), [sx, sz] = toShared(ll.lat, ll.lon), up = c.carY - c.driveHeight(x, z);
    const way = st.h + (st.slip || 0); // (the way it's travelling, which in a slide isn't the way it points)
    return sent = { position: [sx, up > 0 && up < 1e4 ? up : 0, sz], rotation: yawQuat(st.h), velocity: [Math.cos(way) * st.v, 0, -Math.sin(way) * st.v], flags: myFlags() };
  };
  const placeHere = (x, z) => { const ll = fromShared(x, z), p = toLocal(c.region, ll.lat, ll.lon); return Math.max(Math.abs(p.x), Math.abs(p.z)) < c.half + 60 ? p : null; };
  net.frame = t => {
    const was = net.drivers.length, drivers = net.drivers = net.remote.at(t, placeHere); if (drivers.length > DRIVERS) drivers.length = DRIVERS;
    const bodies = net.bodies = [];
    const races = c.races, race = races.race, launching = !!(race && race.started && race.startAt && raceNow() - race.startAt < 3000); // (let the grid pull away through each other)
    for (const car of drivers) {
      car.y = c.driveHeight(car.x, car.z) + car.up + 0.5; car.color = lookFor(car).color; // (the level it's on: a deck, or the street under it; its paint)
      const physical = car.collision; if (!physical.active) { car.ghost = false; continue; }
      bodies.push(physical);
      // one that is inside our car (the same start, a reset, or each seeing the other a moment late) would hold both
      // for good: it's passed through till they part. Either outline in the other's body counts. At GO the whole grid
      // is passed through for three seconds, so a car still waiting at the line cannot box in the cars behind it.
      const d = Math.hypot(physical.x - st.pos.x, physical.z - st.pos.z), sameRace = !!(race && races.session.heat?.racers.some(r => !r.left && r.id === car.networkId));
      const overlap = d < 5.5 && (!!bodyHit(st.pos.x, st.pos.z, st.h, (wx, wz) => carAt([physical], wx, wz), body) || !!bodyHit(physical.x, physical.z, physical.h, (wx, wz) => carAt([st.pos], wx, wz, st.h)));
      if (overlap && !car.ghost && !(launching && sameRace) && c.started) net.bumped.push(physical); // (it ran into us: our half of the bump, in update)
      car.ghost = (launching && sameRace) || (d < 5.5 && (car.ghost || overlap));
      physical.ghost = car.ghost;
    }
    net.solid = bodies.some(b => b.ghost) ? bodies.filter(b => !b.ghost) : bodies;
    net.cars = drivers.length ? c.traffic.cars.concat(drivers) : c.traffic.cars;
    if (drivers.length !== was) net.update();
    if (!was && drivers.length) flash(drivers.length > 1 ? drivers.length + ' other drivers are nearby' : 'Another driver is nearby', 'good', 'online');
  };
  net.clear = () => { net.drivers = []; net.bodies = []; net.solid = []; net.cars = c.traffic.cars; };
  // The nearest drawn as they are, the rest as stand-ins (the region's onlineView)
  net.sync = (dim, eye) => { const real = realCars(net.drivers, dim, eye, lookFor); c.onlineView.sync(real.size ? net.drivers.filter(car => !real.has(car)) : net.drivers, dim, eye); };
  // The Drivers panel: on/off, name, who's nearby and an invite link (drivers-panel.js). Its dot on the HUD button
  // follows the connection, and the link is the address you're driving at, so a friend opens it in the same streets.
  net.copyText = async (text, message = 'Link copied', key = 'invite') => {
    try { await navigator.clipboard.writeText(text); flash(message, 'good', key); return; } catch {}
    try {
      const field = document.createElement('textarea'); field.value = text; field.setAttribute('readonly', ''); field.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.append(field); field.select(); const done = document.execCommand('copy'); field.remove();
      flash(done ? message : 'Could not copy the link', done ? 'good' : 'bad', key);
    } catch { flash('Could not copy the link', 'bad', key); }
  };
  const copyInvite = () => {
    const url = new URL(location.href);
    url.searchParams.delete('race'); url.searchParams.delete('host'); url.searchParams.delete('heat'); // (this is the place link, not a race invite)
    net.copyText(url.toString(), 'Invite link copied — send it to a friend');
  };
  const driversView = () => ({ online, started: c.started, status: net.linkState, name: net.username, cars: net.drivers, x: st.pos.x, z: st.pos.z });
  const driversUi = driversPanel($('driversBody'), {
    toggle: on => { online = on; keep(LS_ONLINE, on); if (c.started) net.goOnline(); else net.update(); if (c.started) flash(on ? 'Other drivers online' : 'Other drivers off — you drive alone', on ? 'good' : '', 'online'); },
    rename: value => { if (validUsername(value) && value !== net.username) saveProgress(progress.rename(value), 'Driver name'); }, // (applyProgress takes it up)
    invite: copyInvite
  });
  net.goOnline = () => {
    net.link?.close(); net.link = null; net.remote.clear();
    net.linkState = online ? 'connecting' : 'off';
    if (!online) net.clear();
    else net.link = carLink({
      design: joined = myDesign(), plain: carType(c.carId), username: net.username, getState: myState,
      onRace: msg => c.races.session.receive(msg),
      onCars: (list, tick) => net.remote.push(list, performance.now() / 1000, tick),
      onStatus: s => {
        const was = net.linkState; net.linkState = s; net.update();
        if (s === 'online') c.races.tryInvite();
        if (s === 'offline' && c.races.session.disconnect()) {
          c.races.leave(true);
          flash('Disconnected from the heat', 'bad', 'race');
        }
        if (s === 'online' && was !== 'online' && !saidOnline) { saidOnline = true; flash('You are online — other drivers can see you', 'good', 'connection'); }
        else if (s === 'offline' && was === 'online') flash('Multiplayer offline — reconnecting', 'bad', 'connection');
      }
    });
    net.update();
  };
  net.update = () => {
    const n = online ? net.drivers.length : 0;
    $('driversDot').className = 'drivers-dot ' + (!online ? 'off' : !c.started ? 'ready' : net.linkState === 'online' ? 'online' : net.linkState === 'offline' ? 'offline' : 'connecting');
    const label = $('driversButton').querySelector('[data-label]'), text = n ? 'Drivers · ' + n : 'Drivers';
    if (label.textContent !== text) label.textContent = text;
    if (driversEl.open) net.redraw();
  };
  net.redraw = () => driversUi.draw(driversView());
  net.rename = name => { if (name !== net.username) { net.username = name; if (c.started) net.goOnline(); else net.update(); } }; // (a new name joins again)
  net.repaint = () => { if (c.started && net.link && myDesign() !== joined) net.goOnline(); }; // (a new paint joins again)
  return net;
}
