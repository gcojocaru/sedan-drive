// Bay coordinates use +x toward the open end. Dimensions are half-length and half-width in metres.
import { BODY } from './drive-core.js';
export const BAY_LENGTH = 3, BAY_WIDTH = 1.5;
export const ALIGN_OFF = 0.35, ALIGN_DEG = 5, PAY_STAR = 5; // centred and straight within these; $ per star above the bay's best

export function bayPoint(bay, along, across = 0) {
  const c = Math.cos(bay.h), s = Math.sin(bay.h);
  return { x: bay.x + c*along + s*across, z: bay.z - s*along + c*across };
}

// How the car sits in the bay: `along` and `across` (+ is the parked car's right) of its middle, `angle` in degrees
// (+ is the nose turned left), `back` the gap from its rear bumper to the bay's end line.
export function parkingGuide(bay, x, z, h, body = BODY) {
  const dx = x - bay.x, dz = z - bay.z, c = Math.cos(bay.h), s = Math.sin(bay.h), along = dx*c - dz*s;
  return { along, across: dx*s + dz*c, angle: Math.atan2(Math.sin(h - bay.h), Math.cos(h - bay.h))*180/Math.PI,
    back: along + Math.min(...body.map(p => p[0])) + BAY_LENGTH };
}

export function parkingAttempt(bay, body = BODY) {
  let previous = bay.start, entered = false, clean = true, hold = 0, time = 0, result = null;
  return {
    update(x, z, h, speed, dt, contact) {
      if (result) return result;
      time += dt;
      if (contact) clean = false;
      const centre = parkingGuide(bay,x,z,h,body), last = parkingGuide(bay,previous.x,previous.z,h,body);
      previous = {x,z};
      const facing = Math.cos(h - bay.h);
      if (centre.along > BAY_LENGTH || Math.abs(centre.across) > BAY_WIDTH || centre.along < -BAY_LENGTH) entered = false;
      if (last.along > BAY_LENGTH && centre.along <= BAY_LENGTH && Math.abs(centre.across) <= BAY_WIDTH && speed < 0 && facing > 0) entered = true;
      const pose = {x,z,h};
      const inside = entered && facing > 0 && body.every(([a,b]) => {
        const p = bayPoint(pose,a,b), q = parkingGuide(bay,p.x,p.z,h,body);
        return Math.abs(q.along) <= BAY_LENGTH && Math.abs(q.across) <= BAY_WIDTH;
      });
      hold = inside && Math.abs(speed) < 0.2 ? hold + dt : 0;
      if (hold >= 0.75) {
        const aligned = Math.abs(centre.angle) <= ALIGN_DEG && Math.abs(centre.across) <= ALIGN_OFF;
        result = {stars:1 + Number(aligned) + Number(clean), aligned, clean, time, across:centre.across, angle:centre.angle};
      }
      return result;
    },
    get time() { return time; }
  };
}

// The live line while backing in: ✓ where it's already within the alignment.
export function guideText(g) {
  const cm = Math.round(Math.abs(g.across)*100), deg = Math.round(Math.abs(g.angle));
  return (Math.abs(g.across) <= ALIGN_OFF ? '✓ ' : '') + (cm ? cm + ' cm ' + (g.across > 0 ? 'right' : 'left') : 'Centred') + ' · ' +
    (Math.abs(g.angle) <= ALIGN_DEG ? '✓ ' : '') + (deg ? deg + '° nose ' + (g.angle > 0 ? 'left' : 'right') : 'Straight') + ' · ' +
    (g.back > 0 ? 'Back ' + g.back.toFixed(1) + ' m' : 'Over the line');
}

// Bests per bay: { [key]: { stars, time } }. More stars wins, then the quicker time.
export const PARK_KEY = 'sedan-park-best-v1';
export const parkKey = (area, bay) => area + ':' + Math.round(bay.x) + ':' + Math.round(bay.z);
export const betterPark = (a, b) => !b || a.stars > b.stars || (a.stars === b.stars && a.time < b.time);
export function readParkBests(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) if ([1,2,3].includes(v?.stars) && v.time > 0 && Number.isFinite(v.time)) out[k] = { stars: v.stars, time: v.time };
  return out;
}
// The bests with this result in, whether it beat the last, and the pay: PAY_STAR for each star above the old best.
export function withParkBest(bests, key, result) {
  const previous = bests[key] || null, improved = betterPark(result, previous), best = improved ? { stars: result.stars, time: result.time } : previous;
  return { bests: { ...bests, [key]: best }, best, previous, improved, pay: PAY_STAR*Math.max(0, result.stars - (previous?.stars || 0)) };
}

// The result card's two lines: exact numbers, what cost a star, and the best.
export function resultText(r, { best, previous, improved, pay }) {
  const stars = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars), t = s => s.toFixed(1) + ' s';
  const cm = Math.round(Math.abs(r.across)*100), deg = Math.abs(r.angle).toFixed(1);
  return {
    title: 'Parked ' + stars + ' · ' + t(r.time) + (improved && previous ? ' · New best!' : '') + (pay ? ' · +$' + pay : ''),
    detail: cm + ' cm off centre · ' + deg + '° off straight' + (r.aligned ? '' : ' (−★ alignment)') + ' · ' + (r.clean ? 'Clean' : 'Contact (−★)') +
      (previous && !improved ? ' · Best ' + '★'.repeat(best.stars) + ' ' + t(best.time) : ''),
  };
}
