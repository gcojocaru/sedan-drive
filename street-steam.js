// Steam from the manholes in the cold (real-map page): soft puffs rising and drifting off the steaming covers nearest
// the camera (weather-fx.js steamFrom, steamOf), drawn with car-fx.js's particle pool in the region's group.
// streetSteam(group, manholes, height, n) → update(dt, x, z, k, wind): k 0–1 how much it steams, wind 0–1.
import * as THREE from 'three';
import { pool } from './car-fx.js';
import { steamFrom } from './weather-fx.js';

export function streetSteam(group, manholes, height, n = 160) {
  const puffs = pool(group, n, THREE.NormalBlending, height);
  let near = [], at = null, owed = 0;
  return function update(dt, x, z, k, wind = 0) {
    if (k > 0 && manholes.length) {
      if (!at || Math.hypot(x - at[0], z - at[1]) > 3) { near = steamFrom(manholes, x, z); at = [x, z]; } // (picked again every 3 m)
      owed += near.length * 8 * k * dt;
      for (; owed >= 1; owed--) {
        const [mx, mz] = near[Math.floor(Math.random() * near.length)], R = () => (Math.random() - 0.5) * 0.4;
        puffs.emit(mx + R(), height(mx, mz) + 0.05, mz + R(), R() + wind * 1.5, 0.5 + Math.random() * 0.4, R() + wind * 0.6, 3 + Math.random(), 0.6, 3, [0.92, 0.93, 0.95, 0.3 * (0.5 + 0.5 * k)]);
      }
    }
    puffs.update(dt);
  };
}
