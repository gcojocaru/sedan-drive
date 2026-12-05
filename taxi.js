// Taxi work is unlocked by the existing delivery rank. Fares earn cash separately.
import { JOB_LEVELS } from './delivery.js';
import { pointAt } from './geom.js';
import { routeTo } from './traffic.js';

export const TAXI_UNLOCK = JOB_LEVELS.find(level => level.name === 'Senior courier').from;
export const TAXI_RADIUS = 3;

export function taxiStops(graph, occupied) {
  const stops = [];
  for (const edge of graph.edges) {
    const lane = edge.lanes[0], road = edge.r;
    if (!lane || /^(motorway|trunk)/.test(road.type) || (road.t.bridge && road.t.bridge !== 'no') || road.t.tunnel === 'yes') continue;
    for (let d = 12; d < lane.len - 6; d += 30) {
      const [lx, lz, ux, uz] = pointAt(lane.pts, lane.cum, d);
      const right = edge.side * road.hw - edge.offs[0];
      const px = lx - uz * (right + edge.side * 0.7), pz = lz + ux * (right + edge.side * 0.7);
      const x = px + uz * edge.side * 1.9, z = pz - ux * edge.side * 1.9, h = Math.atan2(-uz, ux);
      if (Math.max(Math.abs(px), Math.abs(pz), Math.abs(x), Math.abs(z)) + TAXI_RADIUS >= graph.half || occupied(x, z, h) || occupied(px, pz, h)) continue;
      stops.push({ x, z, h, px, pz, name: road.name });
    }
  }
  return stops;
}

export function planTaxi(graph, stops, car, random = Math.random) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const pickups = [...stops].sort((a, b) => dist(a, car.pos) - dist(b, car.pos)).slice(0, 8);
  for (const pickup of pickups) {
    const approach = routeTo(graph, car.pos.x, car.pos.z, car.h, pickup.x, pickup.z);
    if (!approach && dist(car.pos, pickup) > TAXI_RADIUS) continue;
    const destinations = stops.filter(p => p.name && dist(p, pickup) >= 60);
    const start = Math.floor(random() * destinations.length);
    for (let i = 0; i < Math.min(24, destinations.length); i++) {
      const destination = destinations[(start + i) % destinations.length];
      const trip = routeTo(graph, pickup.x, pickup.z, pickup.h, destination.x, destination.z);
      if (trip) return { pickup, destination, approach, trip };
    }
  }
  return null;
}

export function taxiRide(plan, id) {
  let phase = 'pickup', score = 100, stopped = 0, reason = '', notice = 0;
  const base = Math.round(12 + plan.trip.len * 0.035);
  return {
    get target() { return phase === 'pickup' ? plan.pickup : phase === 'aboard' ? plan.destination : null; },
    get aboard() { return phase === 'aboard'; },
    get satisfaction() { return Math.round(score); },
    get reason() { return notice > 0 ? reason : ''; },
    get stopping() { return stopped > 0; },
    update(car, dt, impact = 0) {
      const target = this.target;
      if (!target) return null;
      if (this.aboard) {
        notice -= dt;
        const brake = car.brake > 0 ? Math.max(0, -car.acc - 4) : 0;
        const corner = Math.max(0, car.v ** 2 * Math.abs(Math.tan(car.steer)) / 2.63 - 4.5);
        const hit = Math.max(0, impact - 1.2) * 2.5;
        const loss = hit + dt * (brake * 1.8 + corner * 1.4);
        if (loss > 0 && score > 0) {
          score = Math.max(0, score - loss);
          if (hit || notice <= 0 || reason !== 'Collision') {
            reason = hit ? 'Collision' : brake >= corner ? 'Hard braking' : 'Sharp turn';
            notice = 1.5;
          }
        }
      }
      stopped = Math.abs(car.v) <= 0.5 && Math.hypot(car.pos.x - target.x, car.pos.z - target.z) <= TAXI_RADIUS ? stopped + dt : 0;
      if (stopped + 1e-9 < 1.5) return null;
      stopped = 0;
      if (phase === 'pickup') { phase = 'aboard'; return null; }
      phase = 'finished';
      const satisfaction = this.satisfaction, tip = Math.round(Math.round(base * 0.4) * satisfaction / 100);
      return { id, to: plan.destination.name, satisfaction, base, tip, total: base + tip };
    }
  };
}
