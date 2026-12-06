// What the weather does to the car and the street beyond the road surface (pure, tested): how dirty the car gets and
// how fast rain washes it, how much the headlight beams show in the air, and how much the manholes steam in the cold.
// car-grime.js and street-steam.js draw them.

// Each source of dirt pulls the car towards its own level at its own rate per metre driven: off the road it ends up
// caked, slush gets most of the way, spray off a wet road only greys the sills. Rain washes it off over a minute or two.
// d: 0 clean … 1 caked; v: m/s; rough: off the road; wet, snow (0–1): the road's; rain (0–1): how hard it rains.
export const DIRT = [['rough', 1, 1 / 120], ['snow', 0.8, 1 / 400], ['wet', 0.3, 1 / 1500]];
export function dirtStep(d, dt, { v = 0, rough = false, wet = 0, snow = 0, rain = 0 } = {}) {
  const go = Math.abs(v) * dt, of = { rough: rough ? 1 : 0, wet, snow };
  for (const [k, top, rate] of DIRT) { const target = top * of[k]; if (target > d) d += (target - d) * Math.min(1, rate * go); }
  return Math.min(1, Math.max(0, d - d * Math.min(1, rain * dt / 80)));
}

// How strongly the beams show as shafts in the air (0–1): fog and falling rain or snow catch the light, and the darker
// it is the more they stand out; by day only fog shows them, faintly.
// kind, amount: the weather (weather.js); night: true at night; dusk: true between sunset and night.
export function beamHaze(kind, amount = 0.7, night = false, dusk = false) {
  const air = kind === 'fog' ? 1 : kind === 'rain' || kind === 'storm' ? 0.75 * Math.min(1, amount || 0.7) : kind === 'snow' ? Math.min(1, amount || 0.7) : kind === 'overcast' ? 0.12 : 0;
  return air * (night ? 1 : dusk ? 0.6 : kind === 'fog' ? 0.15 : 0);
}

// How much the manholes steam (0–1): from 5 °C down, fully by −5 °C; a preset with no temperature steams when it snows.
export function steamOf(w) {
  if (Number.isFinite(w?.temp)) return Math.min(1, Math.max(0, (5 - w.temp) / 10));
  return w?.kind === 'snow' ? 0.8 : 0;
}

// Not every manhole steams: about one in three, the same ones every visit (by where they lie).
export const steams = ([x, z]) => { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return h - Math.floor(h) < 0.35; };

// The steaming manholes nearest (x, z), within r m, the nearest first, at most n.
export function steamFrom(manholes, x, z, r = 70, n = 6) {
  const near = [];
  for (const m of manholes) { const d = Math.hypot(m[0] - x, m[1] - z); if (d < r && steams(m)) near.push([d, m]); }
  return near.sort((a, b) => a[0] - b[0]).slice(0, n).map(([, m]) => m);
}
