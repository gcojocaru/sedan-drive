import * as THREE from 'three';
import { TAXI_UNLOCK, TAXI_RADIUS, taxiStops, planTaxi, taxiRide } from './taxi.js';
import { nearestOn, routeTo } from './traffic.js';
import { trimLine } from './geom.js';
import { pedestrianFigures } from './pedestrian-figures.js';

export function taxiHud(mapOf, pay, flash) {
  const el = id => document.getElementById(id);
  const button = el('taxiButton'), panel = el('taxiStatus'), title = el('taxiTitle'), detail = el('taxiDetail');
  const meter = el('taxiMeter'), value = el('taxiPercent'), mood = el('taxiMood'), action = el('taxiAction');
  let map, stops, ring, people, ride, path, remaining, recheck = 0, unpaid, saving = false;
  function prepare(active) {
    if (map === active) return;
    map = active;
    stops = taxiStops(map.graph, (x, z, h) => map.furnitureHit(x, z, h) || map.inBuilding(x, z, 1));
    ring = new THREE.Mesh(new THREE.RingGeometry(TAXI_RADIUS - 0.16, TAXI_RADIUS, 48),
      new THREE.MeshBasicMaterial({ color: 0xffc65f, depthWrite: false, side: THREE.DoubleSide }));
    ring.name = 'taxi_stop'; ring.rotation.x = -Math.PI / 2; ring.visible = false; map.world.add(ring);
    people = pedestrianFigures(map.world, 1, map.driveHeight);
  }
  function mark(target, boarding) {
    ring.visible = !!target;
    people.sync(boarding ? [{ x: target.px, z: target.pz, h: target.h, v: 0, phase: 0,
      look: { scale: 1, shirt: 8, hair: 2, pants: 1, skin: 2 } }] : []);
    if (!target) return;
    const base = map.driveHeight(target.x, target.z);
    ring.position.set(target.x, base + 0.14, target.z);
    const vertices = ring.geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      vertices.setZ(i, map.driveHeight(target.x + vertices.getX(i), target.z - vertices.getY(i)) - base);
    }
    vertices.needsUpdate = true;
    ring.geometry.computeBoundingSphere();
    ring.material.color.set(boarding ? 0xffc65f : 0x68e6d3);
  }
  function clear() {
    if (ride) mark(null, false);
    ride = path = remaining = null; recheck = 0;
    panel.hidden = true; mood.hidden = true;
  }
  async function collect() {
    if (!unpaid || saving) return;
    saving = true; action.disabled = true;
    const receipt = unpaid;
    const ok = await pay(receipt);
    saving = false; action.disabled = false;
    if (!ok) { action.textContent = 'Retry payment'; return; }
    unpaid = null; action.textContent = 'Done';
  }
  action.onclick = () => { if (unpaid) collect(); else clear(); };
  return {
    get target() { return ride?.target; },
    get route() { return remaining; },
    get aboard() { return !!ride?.aboard; }, // (a passenger in the car)
    leaveRegion() {
      if (ride) clear();
      map = stops = ring = people = null;
    },
    unlock(jobs) {
      const left = Math.max(0, TAXI_UNLOCK - jobs);
      button.disabled = left > 0;
      button.textContent = left ? `Taxi · ${left} more ${left === 1 ? 'delivery' : 'deliveries'}` : 'Taxi shift';
    },
    start(car, jobs) {
      if (unpaid) { panel.hidden = false; collect(); return; }
      if (ride || jobs < TAXI_UNLOCK) return;
      prepare(mapOf());
      const plan = planTaxi(map.graph, stops, car);
      if (!plan) { flash('No reachable taxi fare here. Try a named street.'); return; }
      ride = taxiRide(plan, crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'));
      path = plan.approach; remaining = path?.pts; recheck = 0;
      mark(ride.target, true); panel.hidden = false; mood.hidden = true;
      title.textContent = 'Pick up passenger' + (ride.target.name ? ' · ' + ride.target.name : '');
      action.textContent = 'Cancel fare';
    },
    update(car, dt, impact) {
      if (!ride) return;
      const before = ride.target, receipt = ride.update(car, dt, impact);
      if (receipt) {
        clear(); unpaid = receipt; panel.hidden = false;
        title.textContent = 'Fare complete · $' + receipt.total;
        detail.textContent = `Base $${receipt.base} · Tip $${receipt.tip} · ${receipt.satisfaction}% satisfaction`;
        action.textContent = 'Saving fare…'; collect(); return;
      }
      const target = ride.target;
      if (target !== before) {
        mark(target, false); title.textContent = 'Drop off · ' + target.name;
        mood.hidden = false; path = null; recheck = 0;
      }
      if (ride.aboard) {
        const n = ride.satisfaction;
        if (meter.value !== n) meter.value = n;
        const label = n + '%';
        if (value.textContent !== label) value.textContent = label;
      }
      recheck -= dt;
      if (recheck <= 0) {
        let pos = path && nearestOn(path, car.pos.x, car.pos.z);
        if (!pos || pos.d > 15) {
          path = routeTo(map.graph, car.pos.x, car.pos.z, car.h, target.x, target.z);
          pos = path && nearestOn(path, car.pos.x, car.pos.z);
        }
        remaining = pos ? trimLine(path.pts, pos.along, 0) : null;
        recheck = 1;
      }
      const dist = Math.ceil(Math.hypot(target.x - car.pos.x, target.z - car.pos.z));
      const instruction = ride.stopping ? (ride.aboard ? 'Passenger leaving…' : 'Passenger boarding…') : dist <= TAXI_RADIUS ? 'Stop at the curb' : dist + ' m to curb';
      const text = ride.reason ? instruction + ' · ' + ride.reason : instruction;
      if (detail.textContent !== text) detail.textContent = text;
    }
  };
}
