// Static objects on the real map. Headings use the same convention as the driving code (+X forward).
import { bbox, gkey, inPoly, seeded, segDist } from './geom.js';
import { bayPoint, BAY_LENGTH, BAY_WIDTH } from './parking-challenge.js';
import { kerbRows } from './kerb-parking.js';
import { HALF } from './osm-query.js';
import { areaProps } from './area-props.js';
let H = HALF; // the region's half-size, for the run of the exported planner below (it passes `half`; synchronous, so nothing else sees it)

export function furnitureKind(t) {
  if (t.indoor === 'yes' || t.location === 'underground' || Number(t.layer) < 0 || (t.level && Number(t.level) !== 0)) return null;
  if (t.amenity === 'bench') return 'bench';
  if (t.barrier === 'bollard' && t.bollard !== 'lowered') return 'bollard';
  if (t.highway === 'bus_stop' || (t.public_transport === 'platform' && t.bus === 'yes')) return 'bus_stop';
  if (['cafe', 'restaurant', 'bar', 'pub'].includes(t.amenity) && t.outdoor_seating !== 'no') return 'cafe'; // a terrace of tables in front (terrace)
  if (t.amenity === 'fountain') return 'fountain';
  if (t.amenity === 'waste_basket') return 'bin';
  if (t.amenity === 'post_box') return 'post_box';
  if (t.amenity === 'bicycle_parking' && (!t.bicycle_parking || /stands|wall_loops|rack/.test(t.bicycle_parking))) return 'bike_rack';
  if (t.advertising === 'column') return 'ad_column'; // (a Morris column)
  if (['poster_box', 'billboard', 'board'].includes(t.advertising)) return t.advertising;
  if (t.amenity === 'drinking_water' && (t.fountain === 'wallace' || /wallace/i.test((t.name || '') + ' ' + (t.description || '')))) return 'wallace';
  if (t.man_made === 'flagpole') return 'flagpole';
  if (t.amenity === 'townhall' || t.amenity === 'embassy' || t.office === 'diplomatic') return 'civic'; // (not drawn itself: wall-ads.js flies flags on its building)
  if ((t.tourism === 'artwork' && /statue|sculpture/.test(t.artwork_type)) || (t.historic === 'memorial' && t.memorial === 'statue')) return 'statue';
  return null;
}

function mappedObject({ kind, t, point: [x,z] }, roadAt) {
  const { drv, de } = roadAt(x, z);
  let h = 0;
  if (drv && de < 25) {
    const len = Math.sqrt(drv.l2), dx = drv.dx / len, dz = drv.dz / len;
    const side = (x - drv.ax) * -dz + (z - drv.az) * dx;
    const dir = Math.abs(side) > 0.1 ? Math.sign(side) : drv.r.lanes.side;
    h = Math.atan2(-dz, dx) + (dir < 0 ? Math.PI : 0);
    // Legacy bus_stop nodes sometimes sit on the vehicle centreline. Put their pole on the kerb.
    if (kind === 'bus_stop' && de < 0.55) {
      const shift = (0.7 - de) * dir;
      x -= dz * shift;
      z += dx * shift;
    }
  }
  if (kind === 'poster_box') h += Math.PI / 2; // (across the sidewalk, read from both ways along it)
  if (kind === 'flagpole' && /^[a-z]{2}\b/i.test(t.country ?? '')) return { kind, x, z, h, flag: t.country.slice(0, 2).toUpperCase() };
  if (kind === 'bench' && typeof t.direction === 'string' && /^\d+(\.\d+)?$/.test(t.direction)) {
    // A bench faces local -Z; OSM bearings are clockwise from north.
    h = -Number(t.direction) * Math.PI / 180;
  }
  return { kind, x, z, h };
}

const sizes = { car: [2.22, 0.9], bench: [0.95, 0.34], bollard: [0.11, 0.11], bus_stop: [0.09, 0.09], cafe_table: [1.0, 0.45],
  shelter: [1.8, 0.75], fountain: [2.6, 2.6], statue: [0.7, 0.7], bin: [0.25, 0.25], post_box: [0.3, 0.25], bike_rack: [1.6, 0.4],
  goal: [3.75, 1], goal_small: [1.6, 0.7], hoop: [0.3, 0.3], net: [6.5, 0.1], swing: [1.5, 0.9], slide: [1.9, 0.5], climber: [1.2, 1.2],
  stall: [1.5, 1.0], headstone: [0.35, 0.1], cross: [0.3, 0.1],
  ad_column: [0.66, 0.66], poster_box: [0.66, 0.1], billboard: [2.1, 0.2], board: [0.6, 0.08], wallace: [0.45, 0.45], flagpole: [0.1, 0.1] };

// A café's terrace: up to three tables (each with a chair either side and a parasol, `colour` 0–3 the café's own) in a
// row along the nearest street, between it and the café, as close to the café as there is clear ground, past the
// sidewalk so people walking keep their way. A café with no clear ground in front gets none.
function terrace({ t, point: [x,z] }, roadAt, clear, add) {
  const { drv, de } = roadAt(x, z);
  if (!drv || de < 3 || de > 25) return;
  const len = Math.sqrt(drv.l2), ux = drv.dx/len, uz = drv.dz/len, along = (x-drv.ax)*ux + (z-drv.az)*uz;
  const side = Math.sign((x-drv.ax)*-uz + (z-drv.az)*ux) || 1, nx = -uz*side, nz = ux*side; // from the street towards the café
  const fx = drv.ax + ux*along, fz = drv.az + uz*along, h = Math.atan2(-uz, ux), colour = Math.floor(seeded(Math.round(x*13 + z*7))()*4);
  const open = (px,pz) => [[0,0],[0.9,0],[-0.9,0],[0,1.1],[0,-1.1]].every(([a,b]) => clear(px + ux*a + nx*b, pz + uz*a + nz*b));
  for (let off = Math.min(drv.hw + de, drv.hw + 12); off >= drv.hw + 2.9; off -= 0.5) {
    let n = 0;
    for (const a of [0, -2.4, 2.4]) { const px = fx + nx*off + ux*a, pz = fz + nz*off + uz*a; if (open(px,pz) && add({ kind:'cafe_table', x:px, z:pz, h, colour })) n++; }
    if (n) return;
  }
}

// Where people may stop a while (pedestrians.js seats): both ends of a bench and a café table's two chairs, sitting,
// and three places to stand by a bus stop's pole, back from the kerb; each facing the way a person there would.
export function restSpots(objects) {
  const out = [];
  for (const { kind, x, z, h } of objects) {
    const c = Math.cos(h), s = -Math.sin(h), at = (a, b, face, sit, roof = false) => out.push({ x: x + c*a - s*b, z: z + s*a + c*b, face, sit, roof });
    // (local a forward along h, b to its right; a bench faces local -Z and a stop's road is on its left, both h + π/2)
    if (kind === 'bench') for (const a of [-0.45, 0.45]) at(a, 0, h + Math.PI/2, true);
    if (kind === 'bus_stop') for (const a of [-0.8, 0, 0.8]) at(a, 1, h + Math.PI/2, false);
    if (kind === 'shelter') for (const a of [-0.5, 0.5]) at(a, 0.35, h + Math.PI/2, true, true); // (on its bench, along the back, under its roof)
    if (kind === 'cafe_table') { at(0.6, 0, h + Math.PI, true); at(-0.6, 0, h, true); }
  }
  return out;
}

// Separating-axis test between two oriented footprints.
function overlaps(a, b) {
  const dx = a.x - b.x, dz = a.z - b.z;
  for (const [u,v] of [[a.c,a.s],[-a.s,a.c],[b.c,b.s],[-b.s,b.c]]) {
    const reach = o => o.l * Math.abs(o.c*u + o.s*v) + o.w * Math.abs(o.c*v - o.s*u);
    if (Math.abs(dx*u + dz*v) > reach(a) + reach(b)) return false;
  }
  return true;
}

function footprint(x,z,h,l,w) { return { x,z,c:Math.cos(h),s:-Math.sin(h),l,w }; }

function lotRows(lot, remaining, clear, add, reserved = 0) {
  const { outer, holes, t } = lot;
  if (lot.kind !== 'parking' || t.amenity !== 'parking' || t.indoor === 'yes' ||
      (t.location && t.location !== 'surface') || Number(t.layer) < 0 || (t.level && Number(t.level) !== 0) ||
      (t.parking && !['surface','street_side','layby'].includes(t.parking))) return;
  const budget = Math.min(remaining, 36, /^\d+$/.test(t.capacity) ? Math.max(0, Number(t.capacity) - reserved) : Infinity);
  if (!budget) return;
  const edges = [];
  let longest = 0, ux = 1, uz = 0;
  for (const ring of [outer, ...holes]) for (let i = 1; i < ring.length; i++) {
    const [ax,az] = ring[i-1], dx = ring[i][0]-ax, dz = ring[i][1]-az, l2 = dx*dx + dz*dz;
    if (!l2) continue;
    edges.push({ ax,az,dx,dz,l2 });
    if (ring === outer && l2 > longest) { longest = l2; ux = dx/Math.sqrt(l2); uz = dz/Math.sqrt(l2); }
  }
  if (!longest) return;
  const local = ([x,z]) => [x*ux + z*uz, z*ux - x*uz];
  const b = bbox(outer.map(local)), limit = H * (Math.abs(ux) + Math.abs(uz));
  const random = seeded(Math.round(outer[0][0]*17 + outer[0][1]*31));
  // Short, narrow lots fit a parallel row. Other lots get rows of perpendicular bays with a driving aisle.
  const parallel = b.z1-b.z0 < 6, along = parallel ? 6 : 3.1, across = parallel ? 5 : 10;
  const rows = Math.max(1, Math.floor((b.z1-b.z0) / across));
  const first = (b.z0+b.z1 - (rows-1)*across)/2;
  let count = 0;
  for (let j = Math.max(0, Math.ceil((-limit-first)/across)); j < rows && first+j*across <= limit; j++) {
    const v = first+j*across;
    for (let u = b.x0+along/2 + Math.max(0, Math.ceil((-limit-b.x0)/along))*along; u < Math.min(limit,b.x1); u += along) {
      if (random() > 0.64) continue;
      const x = u*ux-v*uz, z = u*uz+v*ux;
      if (Math.max(Math.abs(x),Math.abs(z)) > H-3 || !inPoly(x,z,outer) || holes.some(r=>inPoly(x,z,r))) continue;
      const h = Math.atan2(-uz,ux) + (parallel ? 0 : Math.PI/2) + (random()<0.5 ? Math.PI : 0);
      const c = Math.cos(h), s = -Math.sin(h);
      // A capsule slightly larger than the sedan encloses its footprint, including bumpers.
      let fits = true;
      for (const d of [-2.2,-1.1,0,1.1,2.2]) {
        const px=x+c*d, pz=z+s*d;
        if (edges.some(edge=>segDist(px,pz,edge)[0] < 1.1) ||
            [-0.95,0,0.95].some(w=>!clear(px-s*w,pz+c*w))) { fits=false; break; }
      }
      if (fits && add({kind:'car',x,z,h,paint:Math.floor(random()*18)}) && ++count >= budget) return;
    }
  }
}

// Reserve a straight reverse approach from a mapped local road into the surface lot.
function parkingBay(car, lot, roadAt, clear, hit) {
  if (roadAt(car.x,car.z).de > 13) return null;
  for (const h of [car.h, car.h + Math.PI]) {
    const bay = {x:car.x, z:car.z, h};
    for (let d = 7; d <= 12; d++) {
      const start = bayPoint(bay,d,0.45), { drv, de } = roadAt(start.x,start.z);
      if (!drv || de > -0.25 || !['service','residential','living_street','unclassified'].includes(drv.r.type) ||
          drv.r.t.bridge || drv.r.t.tunnel) continue;
      const middle = bayPoint(bay,d/2);
      const corridor = footprint(middle.x,middle.z,h,d/2 + BAY_LENGTH,BAY_WIDTH);
      if (hit(car.x,car.z,h,BAY_LENGTH,BAY_WIDTH)) break;
      let open = true;
      for (let a = -BAY_LENGTH; open && a <= d+BAY_LENGTH; a += 0.5) {
        const centre = bayPoint(bay,a);
        if (hit(centre.x,centre.z,h,0.25,BAY_WIDTH)) { open=false; break; }
        for (const w of [-BAY_WIDTH,0,BAY_WIDTH]) {
          const {x,z} = bayPoint(bay,a,w);
          const inLot = inPoly(x,z,lot.outer) && !lot.holes.some(r => inPoly(x,z,r));
          if (Math.max(Math.abs(x),Math.abs(z)) >= H || !clear(x,z) ||
              (!inLot && (a <= BAY_LENGTH || roadAt(x,z).de > 0))) { open=false; break; }
        }
      }
      if (open) return { ...bay, start:{...start,h}, corridor };
      break; // a longer approach along this same line would cross the obstruction too
    }
  }
  return null;
}

// kerbs: { roads, stops: [[x, z], …] crossings and signals } to line the parking strips with cars (kerb-parking.js)
export function planFurniture(nodes, polys, roadAt, clear, half = HALF, approachClear = clear, kerbs = null) {
  H = half;
  const objects = [], grid = new Map();
  function hit(x,z,h=0,l=2.2,w=0.88) {
    const box = footprint(x,z,h,l,w), ix=Math.floor(x/8), iz=Math.floor(z/8);
    for (let i=ix-1; i<=ix+1; i++) for (let j=iz-1; j<=iz+1; j++) {
      for (const o of grid.get(gkey(i,j)) || []) if (overlaps(box,o)) return o.kind;
    }
    return null;
  }
  function add(o) {
    const [l,w] = sizes[o.kind];
    if (Math.max(Math.abs(o.x),Math.abs(o.z)) > H || hit(o.x,o.z,o.h,l,w)) return false;
    // A boarding platform and a legacy pole can describe the same stop.
    if (o.kind === 'bus_stop' && hit(o.x,o.z,o.h,2,1) === 'bus_stop') return false;
    const key = gkey(Math.floor(o.x/8),Math.floor(o.z/8));
    if (!grid.has(key)) grid.set(key,[]);
    grid.get(key).push({ ...footprint(o.x,o.z,o.h,l,w), kind:o.kind });
    objects.push(o);
    return true;
  }
  for (const node of nodes) {
    if (!sizes[node.kind] && node.kind !== 'cafe') continue; // (a town hall or embassy: flags on its walls instead, ad-mesh.js)
    if (node.kind === 'cafe') { terrace(node, roadAt, clear, add); continue; }
    const o = mappedObject(node, roadAt);
    // a stop with a shelter: beside the pole, back from the kerb, open to the street (on the shelter's left, as the stop's)
    if (add(o) && o.kind === 'bus_stop' && node.t.shelter === 'yes') add({ kind:'shelter', x:o.x + 2.6*Math.cos(o.h) + 1.4*Math.sin(o.h), z:o.z - 2.6*Math.sin(o.h) + 1.4*Math.cos(o.h), h:o.h });
  }
  const pitches = areaProps(polys, clear, add);
  let bay = null, reservedLot = null;
  for (const lot of polys) {
    lotRows(lot, 1, clear, car => {
      bay = parkingBay(car, lot, roadAt, approachClear, hit);
      return !!bay;
    });
    if (bay) { reservedLot = lot; break; }
  }
  let parked = 0;
  for (const lot of polys) {
    if (parked >= 160) break;
    lotRows(lot, 160-parked, clear, car => {
      if (bay && overlaps(bay.corridor,footprint(car.x,car.z,car.h,...sizes.car))) return false;
      if (!add(car)) return false;
      parked++;
      return true;
    }, lot === reservedLot ? 1 : 0);
  }
  if (kerbs) kerbRows(kerbs.roads, [...kerbs.stops.map(([x, z]) => [x, z, 8]), ...objects.filter(o => o.kind === 'bus_stop' || o.kind === 'shelter').map(o => [o.x, o.z, 14])], add);
  return { objects, hit, bay, pitches };
}
