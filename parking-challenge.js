// Bay coordinates use +x toward the open end. Dimensions are half-length and half-width in metres.
import { BODY } from './drive-core.js';
export const BAY_LENGTH = 3, BAY_WIDTH = 1.5;

export function bayPoint(bay, along, across = 0) {
  const c = Math.cos(bay.h), s = Math.sin(bay.h);
  return { x: bay.x + c*along + s*across, z: bay.z - s*along + c*across };
}

export function parkingAttempt(bay, body = BODY) {
  let previous = bay.start, entered = false, clean = true, hold = 0, result = null;
  function local(x, z) {
    const dx = x - bay.x, dz = z - bay.z, c = Math.cos(bay.h), s = Math.sin(bay.h);
    return { along: dx*c - dz*s, across: dx*s + dz*c };
  }
  return {
    update(x, z, h, speed, dt, contact) {
      if (result) return result;
      if (contact) clean = false;
      const centre = local(x,z), last = local(previous.x,previous.z);
      previous = {x,z};
      const facing = Math.cos(h - bay.h);
      if (centre.along > BAY_LENGTH || Math.abs(centre.across) > BAY_WIDTH || centre.along < -BAY_LENGTH) entered = false;
      if (last.along > BAY_LENGTH && centre.along <= BAY_LENGTH && Math.abs(centre.across) <= BAY_WIDTH && speed < 0 && facing > 0) entered = true;
      const pose = {x,z,h};
      const inside = entered && facing > 0 && body.every(([a,b]) => {
        const p = bayPoint(pose,a,b), q = local(p.x,p.z);
        return Math.abs(q.along) <= BAY_LENGTH && Math.abs(q.across) <= BAY_WIDTH;
      });
      hold = inside && Math.abs(speed) < 0.2 ? hold + dt : 0;
      if (hold >= 0.75) {
        const aligned = facing >= Math.cos(5*Math.PI/180) && Math.abs(centre.across) <= 0.35;
        result = {stars:1 + Number(aligned) + Number(clean), aligned, clean};
      }
      return result;
    }
  };
}
