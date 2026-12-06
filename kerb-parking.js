// Cars parked along the kerbs. Which streets have kerbside parking: the map's parking tags (parking:left/right/both,
// and the older parking:lane:*), else city streets with sidewalks (residential, unclassified, tertiary, secondary).
// Such a street gets a parking strip (PARK m) along each kerb outside its traffic lanes: an untagged street is widened by
// it where the buildings leave room (a street the map gives a width keeps it, if its lanes still fit inside), so the
// lanes, the traffic and the markings stay where they were. kerbRows lines the strips with cars, clear of junctions,
// crossings and bus stops. Pure, tested; world.js calls widenForParking before the lanes are laid out
// (road-layout.js laneLayout reads road.park), street-furniture.js calls kerbRows. Painted bike lanes (cycleway:*=lane) are
// strips too (BIKE m, between the parked cars and the traffic), placed first, as the map states them; bikeMarks gives
// their white bike symbols and arrows, which world.js paints with the lane markings.
import { gkey, seeded, segDist } from './geom.js';

export const PARK = 2.2; // m: a parking strip's width
export const BIKE = 1.5; // m: a painted bike lane's
const INFER = new Set(['residential', 'unclassified', 'tertiary', 'secondary']);
const TAGGED = new Set(['residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'living_street', 'service', 'road']);
const YES = /^(lane|street_side|on_kerb|half_on_kerb|shoulder|yes|parallel|diagonal|perpendicular|marked|inline|painted_area_only)$/;
const NO = /^(no|separate|no_parking|no_stopping|no_standing|fire_lane|none)$/;

// t: a street's tags. → [left, right] (each true, false), or null when the map says nothing
export function parkingSides(t = {}) {
  const read = side => { for (const k of ['parking:' + side, 'parking:lane:' + side]) { const v = t[k]; if (v && YES.test(v)) return true; if (v && NO.test(v)) return false; } return null; };
  const both = read('both'), left = read('left') ?? both, right = read('right') ?? both;
  return left === null && right === null ? null : [!!left, !!right];
}

// t: a street's tags; one: whether it's one-way; side: the driving side. → [left, right] painted bike lanes (true, or
// 'back' for one that runs against the way: a one-way street's contraflow lane), or null
export function bikeSides(t = {}, one = false, side = 'right') {
  const far = side === 'left' ? 1 : 0; // a one-way street's far kerb, where a contraflow lane goes
  const read = (k, i) => { const v = t['cycleway:' + k]; if (!v) return null; if (!/^(lane|opposite_lane)$/.test(v)) return false;
    return v === 'opposite_lane' || t['cycleway:' + k + ':oneway'] === '-1' || (one && i === far && t['oneway:bicycle'] === 'no') ? 'back' : true; };
  const left = read('left', 0) ?? read('both', 0), right = read('right', 1) ?? read('both', 1);
  const s = left !== null || right !== null ? [left || false, right || false] : t.cycleway === 'lane' ? (one ? [far === 1, far === 0] : [true, true])
    : t.cycleway === 'opposite_lane' && one ? [far === 0 && 'back', far === 1 && 'back'] : null;
  return s && (s[0] || s[1]) ? s : null;
}

// Building edges in 16 m cells, to ask how far a point is from the nearest wall on either side of a street.
function walls(footprints) {
  const grid = new Map();
  for (const b of footprints) for (const ring of [b.outer, ...(b.holes || [])]) for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], dx = ring[i][0] - ax, dz = ring[i][1] - az, s = { ax, az, dx, dz, l2: dx * dx + dz * dz || 1e-9 };
    for (let x = Math.floor(Math.min(ax, ax + dx) / 16); x <= Math.floor(Math.max(ax, ax + dx) / 16); x++)
      for (let z = Math.floor(Math.min(az, az + dz) / 16); z <= Math.floor(Math.max(az, az + dz) / 16); z++) { const k = gkey(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); }
  }
  return grid;
}

// roads: world.js drivable roads ({ g, t, type, hw, walk }); footprints: ground-level building outlines ({ outer, holes });
// side: the region's driving side ('right', 'left'). Sets road.bike = { w, sides: [left, right] } on the streets the map
// gives painted bike lanes and road.park on the streets that park, and widens road.hw where the strips don't fit inside it. Strips on both kerbs where they fit (inside, or widened where
// the walls leave room for the sidewalks too), else on the kerb on the driving side, inside the street (a one-way Paris
// rue: one lane and a row of cars). → how many streets get strips
export function widenForParking(roads, footprints, side = 'right') {
  const grid = walls(footprints);
  // whether every point along the street, away from its ends, has `need` metres to the nearest wall on both sides
  const roomy = (g, need) => {
    for (let i = 1; i < g.length; i++) {
      const [ax, az] = g[i - 1], dx = g[i][0] - ax, dz = g[i][1] - az, L = Math.hypot(dx, dz);
      for (let s = 3; s < L - 3; s += 6) {
        const x = ax + dx * s / L, z = az + dz * s / L, seen = new Set();
        for (let cx = Math.floor((x - need) / 16); cx <= Math.floor((x + need) / 16); cx++) for (let cz = Math.floor((z - need) / 16); cz <= Math.floor((z + need) / 16); cz++)
          for (const w of grid.get(gkey(cx, cz)) || []) if (!seen.has(w)) { seen.add(w); if (segDist(x, z, w)[0] < need) return false; }
      }
    }
    return true;
  };
  const strips = s => (s[0] ? 1 : 0) + (s[1] ? 1 : 0);
  let n = 0;
  for (const r of roads) {
    const t = r.t;
    if (!r.drive || t.area === 'yes' || (t.bridge && t.bridge !== 'no') || (t.tunnel && t.tunnel !== 'no') || t.junction === 'roundabout' || t.junction === 'circular' || !TAGGED.has(r.type)) continue;
    let length = 0; for (let i = 1; i < r.g.length; i++) length += Math.hypot(r.g[i][0] - r.g[i - 1][0], r.g[i][1] - r.g[i - 1][1]);
    if (length < 25) continue;
    const one = /^(yes|1|true|-1)$/.test(t.oneway), lanes = Math.max(1, parseInt(t.lanes) || (one ? 1 : r.hw >= 2.6 ? 2 : 1));
    const fits = (hw, w) => (hw - 0.35 - w / 2) * 2 / lanes >= 2.75, mapped = parseFloat(t.width) > 1 && parseFloat(t.width) < 40;
    // w m of strips more: inside the street, else widened (a mapped width is kerb to kerb: never) where the walls leave room
    const room = w => fits(r.hw, used + w) || (!mapped && roomy(r.g, r.hw + w / 2 + (r.walk ? 2.2 : 0) + 0.4) && (r.hw += w / 2, true));
    let used = 0;
    const bike = bikeSides(t, one, side);
    if (bike && room(strips(bike) * BIKE)) { r.bike = { w: BIKE, sides: bike }; used = strips(bike) * BIKE; n++; }
    const sides = parkingSides(t) ?? (INFER.has(r.type) && r.walk ? [true, true] : null);
    if (!sides || !strips(sides)) continue;
    const kerb = side === 'left' ? [true, false] : [false, true];
    const park = (strips(sides) === 2 ? [sides, kerb] : [sides]).find(s => room(strips(s) * PARK));
    if (!park) continue;
    r.park = { w: PARK, sides: park };
    if (!r.bike) n++;
  }
  return n;
}

// roads: after prepareRoads (road.lanes, road.markSections); avoid: [[x, z, r], …] (crossings, bus stops: no car within
// r m); add(car) → whether it fit; max: the most cars, the ones nearest the region's middle (where a drive starts) first.
// Cars stand in the strip facing the way the lane beside them runs, one every 5.6 m, with gaps, and keep 9 m off junctions.
export function kerbRows(roads, avoid, add, max = 2000) {
  const near = new Map();
  for (const a of avoid) { const k = gkey(Math.floor(a[0] / 16), Math.floor(a[1] / 16)); if (!near.has(k)) near.set(k, []); near.get(k).push(a); }
  const blocked = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [ax, az, r] of near.get(gkey(Math.floor(x / 16) + i, Math.floor(z / 16) + j)) || []) if ((x - ax) ** 2 + (z - az) ** 2 < r * r) return true; return false; };
  const slots = [];
  for (const r of roads) {
    if (!r.park || !r.markSections) continue;
    const off = r.hw - r.park.w / 2, rand = seeded(Math.round(r.g[0][0] * 13 + r.g[0][1] * 7));
    for (const [k, sign] of [[0, -1], [1, 1]]) { // left, right of the way's own direction ((-dz, dx) is its right)
      if (!r.park.sides[k]) continue;
      const L = r.lanes, way = L?.one || (L && sign === L.side ? 1 : -1); // the lane beside the kerb runs this way
      for (const line of r.markSections) {
        let total = 0; const cum = [0];
        for (let i = 1; i < line.length; i++) cum.push(total += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
        for (let s = 9 + 2.8, i = 0; s <= total - 9 - 2.8; s += 5.6) {
          if (rand() < 0.22) continue; // an empty bay now and then
          while (i < line.length - 2 && cum[i + 1] < s) i++;
          const [ax, az] = line[i], dx = line[i + 1][0] - ax, dz = line[i + 1][1] - az, l = Math.hypot(dx, dz) || 1, u = (s - cum[i]) / l;
          const x = ax + dx * u - sign * dz / l * off, z = az + dz * u + sign * dx / l * off;
          if (blocked(x, z)) continue;
          const h = Math.atan2(-dz * way, dx * way) + (rand() - 0.5) * 0.04;
          slots.push({ kind: 'car', x, z, h, paint: Math.floor(rand() * 18) });
        }
      }
    }
  }
  slots.sort((a, b) => a.x * a.x + a.z * a.z - b.x * b.x - b.z * b.z);
  let n = 0;
  for (const c of slots) if (add(c) && ++n >= max) break;
  return n;
}

// The bike symbol, as it reads to a rider coming up to it: across the lane x (m, wheels either side), along it y (forward;
// stretched 1.8 times, as road markings are, to read at a glance), then an arrow ahead. Strokes [[x, y], …].
const ring = (cx, cy, r) => Array.from({ length: 13 }, (_, i) => [cx + r * Math.cos(i * Math.PI / 6), cy + r * Math.sin(i * Math.PI / 6)]);
const GLYPH = [ring(-0.38, 0.25, 0.25), ring(0.38, 0.25, 0.25), [[-0.38, 0.25], [-0.02, 0.25], [0.28, 0.62], [0.38, 0.25]], [[-0.02, 0.25], [-0.15, 0.62], [-0.38, 0.25]],
  [[-0.15, 0.62], [0.28, 0.62], [0.2, 0.72]], [[-0.25, 0.64], [-0.05, 0.64]]].map(l => [l.map(([x, y]) => [x, y * 1.8]), 0.09]);
const ARROW = [[[[0, 1.7], [0, 2.9]], 0.12], [[[-0.28, 2.45], [0, 2.9], [0.28, 2.45]], 0.12]];

// roads: after prepareRoads, with road.bike. → the white strokes of a bike symbol and arrow every 50 m along each bike lane,
// pointing the way it runs: [[ax, az, bx, bz, width], …]
// The way a road's bike lane on side k (sign −1 left, 1 right) is ridden (1 along the road's line, −1 against) and how
// far right of the line its middle is.
const bikeWay = (r, k, sign) => { const L = r.lanes; return { way: (L.one || (sign === L.side ? 1 : -1)) * (r.bike.sides[k] === 'back' ? -1 : 1), off: L.shift + sign * (L.edge + r.bike.w / 2) }; };
// roads: after prepareRoads, with road.bike. → each bike lane's middle as a line [[x, z], …] in the way it's ridden
// (cyclists.js rides them)
export function bikeLanes(roads) {
  const out = [];
  for (const r of roads) {
    if (!r.bike || !r.lanes || !r.markSections) continue;
    for (const [k, sign] of [[0, -1], [1, 1]]) {
      if (!r.bike.sides[k]) continue;
      const { way, off } = bikeWay(r, k, sign);
      for (const line of r.markSections) {
        const g = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / l * off, p[1] + (b[0] - a[0]) / l * off]; });
        if (g.length > 1) out.push(way > 0 ? g : g.reverse());
      }
    }
  }
  return out;
}
export function bikeMarks(roads) {
  const out = [];
  for (const r of roads) {
    const L = r.lanes;
    if (!r.bike || !L || !r.markSections) continue;
    for (const [k, sign] of [[0, -1], [1, 1]]) {
      if (!r.bike.sides[k]) continue;
      const { way, off } = bikeWay(r, k, sign);
      for (const line of r.markSections) {
        let total = 0; const cum = [0];
        for (let i = 1; i < line.length; i++) cum.push(total += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
        for (let s = way > 0 ? 6 : total - 6, i = 0; s >= 6 && s <= total - 6; s += 50 * way) {
          i = 0; while (i < line.length - 2 && cum[i + 1] < s) i++;
          const [ax, az] = line[i], dx = line[i + 1][0] - ax, dz = line[i + 1][1] - az, l = Math.hypot(dx, dz) || 1, u = (s - cum[i]) / l;
          const fx = dx / l * way, fz = dz / l * way, x0 = ax + dx * u - dz / l * off, z0 = az + dz * u + dx / l * off; // forward (fx, fz); its right is (-fz, fx)
          const at = ([x, y]) => [x0 + fx * y - fz * x, z0 + fz * y + fx * x];
          for (const [stroke, w] of [...GLYPH, ...ARROW]) for (let j = 1; j < stroke.length; j++) out.push([...at(stroke[j - 1]), ...at(stroke[j]), w]);
        }
      }
    }
  }
  return out;
}
