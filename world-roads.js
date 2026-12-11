// The roads, built for world.js buildWorld(): the road and path tag tables (widths, sidewalks, labels), sorting the map's
// lines into roads, paths, rivers, rails, barriers and coast and laying them into the ground layers with their lane
// markings and stop lines (layRoads), the roadAt lookup (roadLookup), zebra crossings (paintCrossings) and railways
// (layRailways). Each takes the layers and buffers buildWorld() made.
import { mappedSurface } from './road-surfaces.js';
import { same, inPoly, bbox, buildingOnRoad, tri, quad, disc, ribbon, offsetLine, cumLen, densify, runs, seaPolys, gkey, segDist } from './geom.js';
import { fillPoly, num } from './world-kit.js';
import { drivingSide } from './road-layout.js';
import { roadRules, lineTris } from './road-signs.js';
import { roadTunnels, isTunnel } from './road-tunnels.js';
import { prepareCurbBlock } from './curb-block.js';
import { widenForParking, bikeMarks } from './kerb-parking.js';

const ROAD = { motorway: 15, trunk: 13, primary: 11, secondary: 10, tertiary: 9, unclassified: 7, residential: 7, living_street: 6, service: 4.6, road: 7, busway: 7, raceway: 10, motorway_link: 7, trunk_link: 7, primary_link: 7, secondary_link: 7, tertiary_link: 7 };
const PATH = { footway: 2.4, cycleway: 2.2, pedestrian: 6, steps: 2, path: 1.8, track: 3.2, bridleway: 2 };
const DIRT = new Set(['path', 'track', 'bridleway']);
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
const SIDEWALK = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'road', 'primary_link', 'secondary_link', 'tertiary_link']);
export const TYPE_LABEL = { motorway: 'Motorway', trunk: 'Main road', primary: 'Main road', secondary: 'Main road', tertiary: 'Road', unclassified: 'Road', residential: 'Residential street', living_street: 'Living street', service: 'Service road', footway: 'Footpath', cycleway: 'Cycle path', pedestrian: 'Pedestrian street', steps: 'Steps', path: 'Path', track: 'Track', bridleway: 'Bridleway', pier: 'Pier' };

function indexCorners(corners, RG) {
  const cornerGrid = new Map();
  for (const {poly} of corners) {
    const bounds = bbox(poly);
    for (let i = Math.floor(bounds.x0/RG); i <= Math.floor(bounds.x1/RG); i++) {
      for (let j = Math.floor(bounds.z0/RG); j <= Math.floor(bounds.z1/RG); j++) {
        const key = gkey(i,j);
        if (!cornerGrid.has(key)) cornerGrid.set(key, []);
        cornerGrid.get(key).push(poly);
      }
    }
  }
  return cornerGrid;
}

function drawLaneMarkings(roads, dashLine, B) { for (const [ax, az, bx, bz, w] of bikeMarks(roads)) dashLine([[ax, az], [bx, bz]], [0, Math.hypot(bx - ax, bz - az)], 0, 9, 0, w, () => true, B); // bike lanes' symbols
  // lane markings: centre line (solid double on 4+ lanes), edge lines on main roads, lane dividers from lanes=*
  for (const r of roads) {
    if (r.hw * 2 < 6.4 || r.type === 'service' || r.type === 'living_street') continue;
    const { edge, total, dividers, shift = 0 } = r.lanes;
    for (const line of r.markSections) {
      const cum = cumLen(line);
      const paint = (off, solid, width) => dashLine(line, cum, off, solid ? 4 : 3, solid ? 0 : 6, width, () => true, B);
      for (const [k, sg] of [[0, -1], [1, 1]]) { const bk = r.bike?.sides[k]; if (MAJOR.has(r.type) || r.park?.sides[k] || bk) paint(shift + sg * edge, true, bk ? 0.2 : 0.14); if (bk && r.park?.sides[k]) paint(shift + sg * (edge + r.bike.w), true, 0.1); } // (also between the lanes and a strip, and a bike lane and the parked cars)
      for (const {offset, boundary} of dividers) {
        if (boundary && total >= 4) {
          paint(offset - 0.12, true, 0.12);
          paint(offset + 0.12, true, 0.12);
        } else paint(offset, false, boundary ? 0.14 : 0.12);
      }
    }
  }
}

export const isBridge = t => t.bridge && t.bridge !== 'no';

// Sorts the lines into roads, paths, rivers, rails, barriers and coast; lays sea, rivers, paths, roads and junction
// corners into the ground layers; paints lane markings, and stop and give-way lines and turn arrows (road-signs.js:
// stops, the map's stop and give_way nodes; signals, its traffic_signals; style, signStyle()); returns those rules.
export function layRoads(lines, elements, { stops, signals, style }, { LAYERS, BUF, DECK, TUN, dashLine, levelWater, terrain }, footprints, curbCrossings, half) {
  const roads = [], paths = [], rivers = [], rows = [], rails = [], barriers = [], coast = [];
  for (const { t, g, nodes } of lines) {
    if (t.railway && t.railway !== 'platform' && !(t.tunnel && t.tunnel !== 'no')) rails.push({ g, t, tram: t.railway === 'tram' });
    if (t.barrier) barriers.push({ g, t });
    else if (t.natural === 'coastline') coast.push(g);
    else if (t.man_made === 'pier') paths.push({ g, hw: (num(t.width) || 3) / 2, t, type: 'pier', name: t.name || '', drive: false });
    else if (t.man_made === 'breakwater' || t.man_made === 'groyne') ribbon(BUF.rock, g, (num(t.width) || 4) / 2, LAYERS.rock[1], true);
    else if (t.highway) {
      if (isTunnel(t) && !ROAD[t.highway]) continue; // (road tunnels: road-tunnels.js, below)
      let w = ROAD[t.highway], drive = true;
      if (!w) { w = PATH[t.highway]; drive = false; }
      if (!w) continue;
      const tw = parseFloat(t.width), ln = parseInt(t.lanes);
      if (drive && ln > 0) w = Math.max(w * 0.7, ln * 3.3 + 0.8);
      if (tw > 1 && tw < 40) w = tw;
      if (t.highway === 'service' && (t.service === 'driveway' || t.service === 'parking_aisle')) w = 3.6;
      (drive ? roads : paths).push({ g, nodes, surface: mappedSurface(t.surface), walk: drive && SIDEWALK.has(t.highway) && !['no', 'none', 'separate'].includes(t.sidewalk), hw: w / 2, t, type: t.highway, name: t.name || t.ref || '', drive });
    } else if (t.waterway && !(t.tunnel && t.tunnel !== 'no') && t.location !== 'underground') { // (not a culvert or a buried canal)
      const ww = { river: 12, canal: 10, stream: 2.5, ditch: 1.2, drain: 1.2 }[t.waterway]; const tw = parseFloat(t.width);
      if (ww) rivers.push({ g, hw: (tw > 0 && tw < 300 ? tw : ww) / 2 });
    } else if (t.natural === 'tree_row') rows.push({ g, t });
  }
  const fb = footprints.map(f => [f, bbox(f.outer)]), built = g => { const b = bbox(g); return fb.some(([f, k]) => k.x0 < b.x1 && k.x1 > b.x0 && k.z0 < b.z1 && k.z1 > b.z0 && buildingOnRoad(f.outer, f.holes, [{ g }])); };
  const tunnels = roadTunnels(roads, [...paths, ...rails], terrain?.height ?? (() => 0), built); // (those that can't be built stay streets, or are left out under a building)
  if (tunnels.drop.size) roads.splice(0, roads.length, ...roads.filter(r => !tunnels.drop.has(r)));
  widenForParking(roads.filter(r => !r.tunnel), footprints, drivingSide(elements)); const seas = seaPolys(coast, half + 50, 3000); // (kerb-parking.js: parking strips, before the lanes are laid out)
  for (const s of seas) fillPoly(terrain?.active ? levelWater : BUF.water, s.outer, s.holes, LAYERS.water[1] + (terrain?.seaLevel || 0));
  const { layout, block } = prepareCurbBlock(roads, drivingSide(elements), paths, curbCrossings, half, footprints);
  for (const {poly, sidewalk, surface} of layout.corners) {
    const layer = surface?.layer ?? 'road', mid = poly.reduce((m, p) => [m[0] + p[0] / poly.length, m[1] + p[1] / poly.length], [0, 0]);
    if (tunnels.low(...mid)?.open === false) { fillPoly(TUN.road, poly, [], LAYERS.road[1]); continue; } // (a junction down in a tunnel)
    fillPoly(BUF[layer], poly, [], LAYERS[layer][1]);
    if (sidewalk) fillPoly(BUF.sidewalk, sidewalk, [], LAYERS.sidewalk[1]);
  }
  for (const r of paths) ribbon((isBridge(r.t) ? DECK : BUF)[DIRT.has(r.type) ? 'dirt' : 'paved'], r.g, r.hw, DIRT.has(r.type) ? LAYERS.dirt[1] : LAYERS.paved[1], true);
  for (const r of roads) {
    const layer = r.tunnel ? 'road' : r.surface.layer, yR = LAYERS[layer][1], walk = r.walk, B = r.tunnel ? TUN : isBridge(r.t) ? DECK : BUF;
    ribbon(B[layer], r.g, r.hw, yR, false);
    if (walk) ribbon(B.sidewalk, r.g, r.hw + 2.2, LAYERS.sidewalk[1], false);
    for (const p of [r.g[0], r.g.at(-1)]) {
      disc(B[layer], p, r.hw, yR, 20);
      if (walk) disc(B.sidewalk, p, r.hw + 2.2, LAYERS.sidewalk[1], 20);
    }
  }
  drawLaneMarkings(roads.filter(r => !isBridge(r.t) && !r.tunnel), dashLine);
  drawLaneMarkings(roads.filter(r => r.tunnel), dashLine, TUN.marks);
  drawLaneMarkings(roads.filter(r => isBridge(r.t)), dashLine, DECK.marks);
  const rules = roadRules(roads, layout.junctions, { stops, signals, style }); rules.style = style; // (road-signs.js: stop and give-way lines, turn arrows; the signs stand later)
  for (const { road, tris } of [...rules.lines.map(l => ({ road: l.road, tris: lineTris(l) })), ...rules.arrows]) {
    const B = road.tunnel ? TUN : isBridge(road.t) ? DECK : BUF;
    for (const [a, b, c] of tris) tri(B.marks, a, b, c, LAYERS.marks[1]);
  }
  return { roads, paths, rivers, rows, rails, barriers, seas, layout, block, tunnels, rules };
}

// Grid of road/path segments: roadAt(x, z) gives the nearest street and drivable street and how far outside them (m).
export function roadLookup(roads, paths, rails, layout) {
  const RG = 25, rgrid = new Map();
  for (const r of roads.concat(paths)) for (let i = 0; i < r.g.length - 1; i++) {
    const a = r.g[i], b = r.g[i + 1], s = { ax: a[0], az: a[1], dx: b[0] - a[0], dz: b[1] - a[1], hw: r.hw, r };
    s.l2 = s.dx * s.dx + s.dz * s.dz || 1e-9;
    const x0 = Math.floor((Math.min(a[0], b[0]) - s.hw) / RG), x1 = Math.floor((Math.max(a[0], b[0]) + s.hw) / RG), z0 = Math.floor((Math.min(a[1], b[1]) - s.hw) / RG), z1 = Math.floor((Math.max(a[1], b[1]) + s.hw) / RG);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) { const k = gkey(ix, iz); let L = rgrid.get(k); if (!L) rgrid.set(k, L = []); L.push(s); }
  }
  const cornerGrid = indexCorners(layout.corners, RG);
  function roadAt(x, z) {
    const i0 = Math.floor(x / RG), j0 = Math.floor(z / RG); let any = null, ae = 1e9, drv = null, de = 1e9;
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      const L = rgrid.get(gkey(i, j)); if (!L) continue;
      for (const s of L) { const e = segDist(x, z, s)[0] - s.hw; if (e < ae) { ae = e; any = s; } if (s.r.drive && e < de) { de = e; drv = s; } }
    }
    if (drv && de > 0 && cornerGrid.get(gkey(i0,j0))?.some(poly => inPoly(x,z,poly))) {
      de = -0.01; // The rounded apron beyond the two road ribbons is also drivable.
      if (de < ae) { any = drv; ae = de; }
    }
    return { any, ae, drv, de };
  }
  const onDrive = (x, z, m = 0) => { const r = roadAt(x, z); return !!r.drv && r.de < -m; };
  const ends = r => [r.g[0], r.g[r.g.length - 1]];
  function onOther(x, z, self) { // on another street/path: one passing under the bridge, or a bridge running alongside it
    const L = rgrid.get(gkey(Math.floor(x / RG), Math.floor(z / RG))); if (!L) return false;
    for (const s of L) {
      if (s.r === self) continue;
      const side = isBridge(s.r.t) && !ends(s.r).some(p => ends(self).some(q => same(p, q))); // parallel deck, not this bridge's continuation
      if (segDist(x, z, s)[0] < s.hw + (side ? 0.8 : 0)) return true;
    }
    return false;
  }
  const railSegs = rails.flatMap(r => r.g.slice(1).map((b, i) => ({ ax: r.g[i][0], az: r.g[i][1], dx: b[0] - r.g[i][0], dz: b[1] - r.g[i][1], l2: (b[0] - r.g[i][0]) ** 2 + (b[1] - r.g[i][1]) ** 2 || 1e-9, bridge: isBridge(r.t) })));
  const nearRail = (x, z) => railSegs.some(s => !s.bridge && Math.abs(x - s.ax) < 60 + Math.abs(s.dx) && Math.abs(z - s.az) < 60 + Math.abs(s.dz) && segDist(x, z, s)[0] < 2);
  return { roadAt, onDrive, onOther, nearRail };
}

// zebra crossings: crossing footways, plus crossing nodes that have no such way
export function paintCrossings(paths, crossPts, { roadAt, onDrive }, { LAYERS, BUF, dashLine }) {
  const crossWays = paths.filter(r => (r.type === 'footway' || r.type === 'path') && (r.t.footway === 'crossing' || r.t.crossing) && !/^(unmarked|no)$/.test(r.t.crossing || '') && r.t['crossing:markings'] !== 'no');
  for (const r of crossWays) dashLine(r.g, cumLen(r.g), 0, 0.5, 0.55, 3, (s, p) => onDrive(p[0], p[1], 0.2));
  const cwPts = crossWays.flatMap(r => r.g);
  for (const c of crossPts) {
    if (cwPts.some(p => Math.abs(p[0] - c[0]) < 4 && Math.abs(p[1] - c[1]) < 4)) continue;
    const r = roadAt(c[0], c[1]); if (!r.drv || r.de > -0.5) continue;
    const L = Math.sqrt(r.drv.l2), ux = r.drv.dx / L, uz = r.drv.dz / L, hw = r.drv.hw - 0.5;
    for (let a = -hw; a + 0.5 <= hw; a += 1.05) {
      const b = a + 0.5, P = (o, l) => [c[0] - uz * o + ux * l, c[1] + ux * o + uz * l];
      quad(BUF.marks, P(a, -1.5), P(b, -1.5), P(b, 1.5), P(a, 1.5), LAYERS.marks[1]);
    }
  }
}

// railways: ballast, sleepers and rails (trams: rails only); rail bridges are left out where they pass over a street
export function layRailways(rails, { onDrive }, { LAYERS, BUF, dashLine }) {
  for (const r of rails) {
    const bridge = isBridge(r.t);
    for (const part of bridge ? runs(densify(r.g, 2), (x, z) => !onDrive(x, z, -0.5)) : [r.g]) {
      if (!r.tram) { ribbon(BUF.ballast, part, 1.7, LAYERS.ballast[1], false); dashLine(part, cumLen(part), 0, 0.26, 0.39, 2.6, () => true, BUF.sleeper, LAYERS.sleeper[1]); }
      for (const o of [0.72, -0.72]) ribbon(BUF.rail, offsetLine(part, o), 0.04, LAYERS.rail[1], false);
    }
  }
}
