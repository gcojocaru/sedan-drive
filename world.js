// The 3D world built from a place's OpenStreetMap elements: ground layers, sea, roads and markings, crossings, railways,
// walls and fences, buildings (buildings.js), trees and street lamps, plus the lookups the game drives on (roadAt,
// areaAt, inBuilding). buildWorld() runs one builder per feature, in an order that later ones depend on. The surfaces
// that face the sky can be made wet or snowy afterwards (setGround).
import { mappedSurface } from './road-surfaces.js';
import * as THREE from 'three';
import { rankFade, seeded, same, joinRings, inPoly, polyArea, bbox, buildingOnRoad, newBuf, quad, disc, ribbon, offsetLine, cumLen, densify, runs, wallStrip, fenceStrip, seaPolys, gkey, segDist, splitByTile } from './geom.js';
import { fillPoly, makeTex, speckle, num, tagColor, matColor, WALL_MAT, weatherLook, bakeShade, ripple } from './world-kit.js';
import { shadeGrid } from './canyon-shade.js';
import { buildBuildings, buildingFootprints, photoTex, photoNormal } from './buildings.js';
import { isGroundBusiness } from './shopfronts.js';
import { isUnderground } from './building-fronts.js';
import { landmarkName, planSigns } from './sign-layout.js';
import { furnitureKind, planFurniture } from './street-furniture.js';
import { addFurniture } from './furniture-mesh.js'; import { addStreetAds } from './ad-mesh.js';
import { addSignMeshes } from './sign-mesh.js';
import { countryCode, drivingSide, mappedStops } from './road-layout.js';
import { addBridgeStructures } from './bridge-mesh.js';
import { levelWaters } from './water-levels.js';
import { bridgeDecks, dryDecks, onLevel } from './bridge-decks.js';
import { roadTunnels, isTunnel } from './road-tunnels.js'; import { addTunnels } from './tunnel-mesh.js';
import { drapeSurface } from './terrain-surface.js';
import { prepareCurbBlock, curbRiseAt, planKerbs, kerbRise } from './curb-block.js';
import { addCurbBlock, addKerbs, kerbMaterial } from './curb-mesh.js';
import { planCovers } from './street-covers.js';
import { addCovers } from './cover-mesh.js';
import { renderRoadsideTrees } from './roadside-trees.js'; import { widenForParking, bikeMarks } from './kerb-parking.js'; import { mappedLamps, nearLamp, LAMP_H } from './lamp-posts.js'; import { treeShape, treeAt, leafSeason } from './tree-kinds.js';
import { HALF } from './osm-query.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TILE = 224; // m: buildings and walls are one mesh per tile (a 5 × 5 grid over the area), so the renderer can skip tiles


function flatMesh(B, mat, uvScale, terrain) {
  if (terrain?.active) B.p = drapeSurface(B.p, terrain);
  const g = new THREE.BufferGeometry(), n = B.p.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
  const nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { nor[i * 3 + 1] = 1; uv[i * 2] = B.p[i * 3] / uvScale; uv[i * 2 + 1] = B.p[i * 3 + 2] / uvScale; }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // Sample the grade across each vertex. Neighbouring triangles then share
  // their light normal along a crease, including separate road/paint meshes.
  if (terrain?.active) {
    const height = terrain.height;
    for (let i = 0; i < B.p.length; i+=3) {
      const x=B.p[i], z=B.p[i+2];
      const nx=height(x-3,z)-height(x+3,z), nz=height(x,z-3)-height(x,z+3);
      const length=Math.hypot(nx,6,nz);
      nor[i]=nx/length; nor[i+1]=6/length; nor[i+2]=nz/length;
    }
  }
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

const LANDUSE = { residential: 'resid', religious: 'resid', commercial: 'urban', retail: 'urban', industrial: 'indus', railway: 'indus', military: 'indus', construction: 'bare', brownfield: 'bare', garages: 'parking' };
function areaKind(t) {
  if ((t.building || t['building:part']) && isUnderground(t)) return null; // (a station or car park below the street)
  if (t.building && t.building !== 'no') return 'building';
  if (t['building:part'] && t['building:part'] !== 'no') return 'part';
  if (t.highway) return t.area === 'yes' ? 'paving' : null;
  if (t.amenity === 'parking') return ['underground', 'multi-storey', 'rooftop'].includes(t.parking) ? null : 'parking';
  if (t.amenity === 'marketplace' || t.railway === 'platform' || t.man_made === 'pier') return 'paving';
  if (t.man_made === 'breakwater' || t.man_made === 'groyne' || t.natural === 'bare_rock' || t.natural === 'scree') return 'rock';
  if (t.natural === 'water' || t.waterway === 'riverbank' || t.water) return 'water';
  if (t.natural === 'tree_row' || t.natural === 'coastline' || t.waterway || t.railway) return null;
  if (LANDUSE[t.landuse]) return LANDUSE[t.landuse];
  if (t.landuse === 'forest' || t.natural === 'wood') return 'forest';
  if (t.leisure === 'pitch' || t.leisure === 'golf_course') return /asphalt|concrete|paving|tartan|acrylic|rubber/.test(t.surface) ? 'paving' : 'pitch'; // (a hard court isn't grass)
  if (t.natural === 'beach' || t.natural === 'sand' || t.leisure === 'playground') return 'sand';
  if (['farmland', 'vineyard', 'allotments', 'orchard'].includes(t.landuse)) return 'farm';
  if (['scrub', 'heath', 'wetland'].includes(t.natural)) return 'scrub';
  if (t.leisure || t.landuse || t.natural) return 'park';
  return null;
}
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

export const HARD = ['parking', 'paving']; // ground the car keeps its road speed on
const NOTREE = ['parking', 'paving', 'water', 'pitch']; // trees keep off these
const isBridge = t => t.bridge && t.bridge !== 'no';

// elements: an Overpass reply's elements; (lat0, lon0) becomes the origin. say(text) shows progress and waits for a repaint.
// setGround(wet, snow) (0–1 each, from weather.js groundOf) wets roads, roofs and ground or lays snow on them;
// reflectLamps(x, z), called as the camera moves, lets the lit street lamps nearest it glint in wet roads; reflectTraffic(on, pick),
// called every frame, does the same for traffic's lamps and signals (world-kit.js weatherLook moving); trafficBeams(k, pick), every
// frame, the pools of light traffic's headlights throw on the road, wet or dry (weatherLook beams).
// terrain: terrain.js loadTerrain() (or nothing: flat); q: { lampLights, facadeDepth, aniso, rooftops, kerbs }: how many street lamps near the car
// really light it, whether windows are set back with rooms behind them, and the photo surfaces' anisotropic filtering (quality.js)
export async function buildWorld(elements, lat0, lon0, scene, say, terrain, { lampLights = 0, facadeDepth = false, treeDetail = 68, half = HALF, aniso = 4, rooftops = true, kerbs = true } = {}, finishCorner) {
  const height = terrain?.height ?? (() => 0);
  await say('Building the streets…');
  const { lines, polys, treePts, crossPts, curbCrossings, stopNodes, entranceNodes, signalPts, lampPts, landmarks, furniture, addressPoints, businesses } = parseElements(elements, lat0, lon0);
  const shade = { shadeMap: { value: null }, shadeHalf: { value: half + 60 }, cutMap: { value: null } }; // (cutMap: the ground cut away over tunnels' cuttings)
  const wx = weatherLook(shade), { wear } = wx;
  const G = groundLayers(scene, wear, terrain, aniso), { LAYERS, BUF } = G;
  if (terrain?.active) levelWaters(polys,height);
  for (const p of polys) {
    if (!LAYERS[p.kind]) continue;
    if (Number.isFinite(p.waterLevel)) {
      fillPoly(G.levelWater, p.outer, p.holes, p.waterLevel + LAYERS.water[1]);
    } else fillPoly(BUF[p.kind], p.outer, p.holes, LAYERS[p.kind][1]);
  }
  const footprints = buildingFootprints(polys);
  const { roads, paths, rivers, rows, rails, barriers, seas, layout, block, tunnels } = layRoads(lines, elements, stopNodes, G, footprints.ground, curbCrossings, half);
  const waters = polys.filter(p => p.kind === 'water').concat(seas.map(p => ({...p, waterLevel: terrain?.seaLevel ?? 0})));
  const riverSegments = rivers.flatMap(r => r.g.slice(1).map(([x,z],i) => {
    const [ax,az] = r.g[i], dx=x-ax, dz=z-az;
    return {ax,az,dx,dz,l2:dx*dx+dz*dz || 1, hw:r.hw};
  }));
  const shoreBounds = waters.map(p => ({p, bounds:bbox(p.outer)}));
  function polygonWaterAt(x,z) {
    let level = -Infinity;
    for (const {p,bounds:b} of shoreBounds) {
      if (x<b.x0 || x>b.x1 || z<b.z0 || z>b.z1) continue;
      if (inPoly(x,z,p.outer) && !p.holes.some(h=>inPoly(x,z,h))) level = Math.max(level,p.waterLevel ?? height(x,z));
    }
    return level;
  }
  function waterAt(x,z) {
    const level = polygonWaterAt(x,z);
    if (Number.isFinite(level)) return level;
    if (riverSegments.some(s=>Math.abs(x-s.ax)<=Math.abs(s.dx)+s.hw && Math.abs(z-s.az)<=Math.abs(s.dz)+s.hw && segDist(x,z,s)[0]<=s.hw)) return height(x,z);
    return level;
  }
  for (const river of rivers) {
    for (const part of runs(densify(river.g, 6), (x,z)=>!Number.isFinite(polygonWaterAt(x,z)))) {
      ribbon(BUF.water,part,river.hw,LAYERS.water[1],true);
    }
  }
  const decks = bridgeDecks([...roads,...paths], height, waterAt, terrain?.extent); // the terrain's reach: a region goes past 640 m
  const roadSurface = decks.active ? decks : terrain;
  const surfaceHeight = roadSurface?.height ?? height;
  const kerbMat = (block || kerbs) && kerbMaterial(wear), kerbBlocks = kerbs ? planKerbs(layout.junctions, roads, paths, curbCrossings, block) : [];
  if (block) addCurbBlock(scene, block, surfaceHeight, kerbMat);
  if (kerbBlocks.length) addKerbs(scene, kerbBlocks, surfaceHeight, kerbMat, TILE);
  const covers = planCovers(roads.filter(r => !r.tunnel), seeded(Math.round(lat0 * 1e4) * 31 + Math.round(lon0 * 1e4)));
  addCovers(scene, covers, surfaceHeight, wear, LAYERS.marks[1] + 0.004); // manholes and drains, over the markings
  const kerbAt = kerbRise(kerbBlocks), rise = block ? (x,z) => curbRiseAt(block,x,z) || kerbAt(x,z) : kerbAt; // (m) what the kerbs raise the pavement by
  const under = [...roads.filter(r => !r.tunnel).map(r => [r, 5]), ...paths.map(r => [r, 3]), ...rails.map(r => [r, 5.5])].filter(([r]) => !isBridge(r.t)).map(([r, clear]) => ({ g: r.g, clear }));
  const dry = dryDecks([...roads,...paths], surfaceHeight, new Set(decks.crossings.map(c => c.road)), under); // bridges over land: a second level, clearing what runs under them
  const deckHeight = (x,z) => dry.top(x,z) ?? surfaceHeight(x,z);
  const driveHeight = onLevel((x,z) => surfaceHeight(x,z) + rise(x,z), dry.top, tunnels.low); // (x, z, y): y the level of what's moving (a deck, a tunnel or the street)
  const land = decks.active ? decks.banks : terrain;
  const landHeight = land?.height ?? height, standHeight = (x,z) => landHeight(x,z) + rise(x,z); // (trees, benches and signs on a raised pavement)
  const base = newBuf();
  const edges = [-4000, ...Array.from({length:21},(_,i)=>64*(i-10)),4000];
  for (let i=1;i<edges.length;i++) for (let j=1;j<edges.length;j++) {
    const [a,b,c,d]=[edges[i-1],edges[i],edges[j-1],edges[j]];
    quad(base,[a,c],[b,c],[b,d],[a,d],-0.03);
  }
  scene.add(flatMesh(base, wear(new THREE.MeshStandardMaterial({map:G.noise,color:'#8a9468',roughness:1}), 'ground'), 5, land));
  addBridgeStructures(scene,decks.crossings,surfaceHeight);
  addBridgeStructures(scene,dry.crossings,deckHeight,surfaceHeight);
  const look = roadLookup(roads, paths, rails, layout), { roadAt } = look;
  paintCrossings(paths, crossPts, look, G);
  layRailways(rails, look, G);
  if (G.levelWater.p.length) scene.add(flatMesh(G.levelWater, LAYERS.water[0], 20));
  if (BUF.gravel.p.length || G.DECK.gravel.p.length) LAYERS.gravel[0].map = photoTex('gravel', aniso);
  if (BUF.cobbles.p.length || G.DECK.cobbles.p.length) LAYERS.cobbles[0].map = cobbleTexture();
  const uvOf = k => LAYERS[k][0].normalMap || k === 'gravel' || k === 'cobbles' ? 1 : k === 'water' ? 20 : 5;
  for (const k in LAYERS) if (BUF[k].p.length) scene.add(flatMesh(BUF[k], LAYERS[k][0], uvOf(k), ['road','gravel','cobbles','sidewalk','marks','dirt','paved'].includes(k) ? roadSurface : k === 'water' ? terrain : land));
  for (const k in G.DECK) if (G.DECK[k].p.length) scene.add(flatMesh(G.DECK[k], LAYERS[k][0], uvOf(k), { ...roadSurface, height: deckHeight }));
  const down = { active: true, step: 2, extent: 1e5, height: (x,z) => tunnels.low(x,z)?.y ?? surfaceHeight(x,z) }; // tunnels: their road and paint (dry, and not cut away), walls and tubes
  for (const k in G.TUN) if (G.TUN[k].p.length) scene.add(Object.assign(flatMesh(G.TUN[k], LAYERS[k][0].clone(), uvOf(k), down), { name: 'tunnel_' + k }));
  addTunnels(scene, tunnels, surfaceHeight);
  const mkMesh = (B, mat, uv, shadow = true) => { // one mesh per TILE under a group (B.f, when there: the facade attribute)
    const group = new THREE.Group(); scene.add(group);
    for (const T of splitByTile(B, TILE).values()) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(T.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(T.c, 3));
      if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(T.uv, 2));
      if (T.f) g.setAttribute('facade', new THREE.Float32BufferAttribute(T.f, 2));
      const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; group.add(m);
    }
    return group;
  };
  buildWalls(barriers, roads, paths, look, G.noise, mkMesh, wear, driveHeight, (x,z) => Number.isFinite(waterAt(x,z)) || dry.top(x,z) !== null);
  const areaAt = areaLookup(polys, seas, half);
  const nB = polys.filter(p => p.kind === 'building').length;
  await say('Raising ' + nB.toLocaleString() + ' buildings…');
  const { blds, inBuilding, frontMat, wallMat, shopLabels } = buildBuildings(footprints, entranceNodes, roadAt, mkMesh, wear, landHeight, countryCode(elements), facadeDepth, roads, shade, businesses, aniso, rooftops);
  const n = half > 700 ? 2048 : 1024;
  shade.shadeMap.value = bakeShade(shadeGrid(blds, half + 60, n), n);
  if (tunnels.segs.length) shade.cutMap.value = bakeShade(tunnels.cut(half + 60, n), n);
  scene.userData.regionTextures = [shade.shadeMap.value, shade.cutMap.value].filter(Boolean); // sampled by shader uniforms on both the ground and the walls
  await say('Planting trees…');
  const trees = plantTrees(scene, treePts, rows, polys, look, areaAt, inBuilding, seeded(Math.round(lat0 * 1e4) * 701 + Math.round(lon0 * 1e4)), half, lat0);
  const updateTrees = renderRoadsideTrees(scene, trees, standHeight, wear, treeDetail);
  const { setLamps, glowTex, lamps, lampLight } = streetLamps(scene, roads.filter(r => !r.tunnel), look, areaAt, inBuilding, wx, driveHeight, lampLights, half, lampPts);
  const clear = signClearance(trees, lamps, look, areaAt, inBuilding);
  const { objects, hit, bay, pitches } = planFurniture(furniture, polys, roadAt, clear, half, (x,z) => clear(x,z,true), { roads, stops: [...crossPts, ...curbCrossings, ...signalPts] });
  const parkedPaint = addFurniture(scene, objects, standHeight, pitches);
  const ads = addStreetAds(scene, { objects, blds, civic: furniture.filter(f => f.kind === 'civic'), roadAt, country: countryCode(elements), seed: Math.round(lat0 * 1e4) * 31 + Math.round(lon0 * 1e4) }, standHeight); // (posters, gable ads, flags)
  const signFree = (x,z) => (!bay || Math.hypot(x-bay.corridor.x,z-bay.corridor.z) > bay.corridor.l + 1) && clear(x,z) && !hit(x,z,0,0.35,0.35);
  const signs = planSigns(layout.junctions, landmarks.filter(site => shopLabels.get(site.source) !== site.label), roadAt, signFree, half);
  addSignMeshes(scene, signs, standHeight);
  const lightFront = await finishCorner?.({ scene, road: LAYERS.road[0], markings: LAYERS.marks[0], wear, height: landHeight, buildings: polys });
  return { updateTrees: (x, z) => { updateTrees(x, z); parkedPaint.near(x, z); }, driveHeight, manholes: covers.manholes, rails, curbBlock: block, roads, paths, rivers, polys, seas, blds, trees, addressPoints, nB, layout, signalPts, crossPts, roadAt, areaAt, inBuilding, furnitureHit: hit, furniture: objects, parkingBay: bay, frontMat, wallMat, setLamps: on => { setLamps(on); lightFront?.(on); ads.lit(on); }, setGround: wx.set, flow: wx.tick, reflectLamps: wx.follow, reflectTraffic: wx.moving, trafficBeams: wx.beams, glowTex, parkedPaint, posts: camPosts(trees, lamps, signs), lampLight };
}

// what the chase camera keeps out of, as geom.js pointGrid points [x, z, r, y0, y1]: tree trunks (not the crowns, which
// overhang the lanes), lamp posts, and sign posts and boards (sign-mesh.js: boards up to 3.6 m wide, about 2.6 m up)
function camPosts(trees, lamps, signs) {
  const o = trees.map(t => [t[0], t[1], 0.24 * t[2], 0, 3.2 * t[2]]).concat(lamps.map(l => [l[0], l[1], 0.12, 0, 7.4]));
  for (const { x, z, dx, dz } of signs) { o.push([x, z, 0.08, 0, 2.6]); for (let a = -1.6; a < 1.7; a += 0.4) o.push([x + dx * a, z + dz * a, 0.25, 2.1, 3.1]); }
  return o;
}

// OSM elements → local metres: lines (ways), polys (closed areas and multipolygons), and the point features we use.
function parseElements(elements, lat0, lon0) {
  const cosL = Math.cos(lat0 * Math.PI / 180), KX = 111320 * cosL, KZ = 110574;
  const P = (lat, lon) => [(lon - lon0) * KX, -(lat - lat0) * KZ];
  const lines = [], polys = [], treePts = [], crossPts = [], curbCrossings = [], stopNodes = [], signalPts = [], lampPts = [];
  const entranceNodes = new Set(), landmarks = [], furniture = [], addressPoints = [], businesses = [];
  function area(kind, outer, holes, t, id, label) {
    if (kind) polys.push({ kind, outer, holes, t, id });
    if (label) landmarks.push({ label, points: outer, source: outer });
  }
  for (const el of elements) {
    if (el.type === 'node') {
      const tags = el.tags || {}, p = P(el.lat, el.lon);
      if (tags['addr:housenumber']) addressPoints.push({text:tags['addr:housenumber'],point:p});
      if (isGroundBusiness(tags)) businesses.push({ t: tags, p });
      const kind = furnitureKind(tags);
      if (kind) furniture.push({ kind, t: tags, point: p });
      const label = landmarkName(tags);
      if (label) landmarks.push({ label, points: [p], source: p });
      const entrance = tags.entrance || (tags.building === 'entrance' ? 'yes' : '');
      if (entrance && entrance !== 'no' && (!tags.level || tags.level.split(';').some(level => Number(level) === 0))) {
        entranceNodes.add(p.join(','));
      }
      if (tags.highway === 'stop') stopNodes.push({ id: el.id, p, tags });
      else if (tags.highway === 'traffic_signals') signalPts.push(p); else if (tags.highway === 'street_lamp') lampPts.push({ p, t: tags });
      else if (tags.highway === 'crossing') {
        if (tags.crossing !== 'no') curbCrossings.push(p);
        if (tags['crossing:markings'] !== 'no') crossPts.push(p);
      }
      else if (tags.natural === 'tree') treePts.push({ p, t: tags });
      continue;
    }
    const t = el.tags || {}, kind = areaKind(t), label = landmarkName(t);
    if (el.type === 'way') {
      if (!el.geometry || el.geometry.length < 2) continue;
      const g = el.geometry.map(p => P(p.lat, p.lon)), closed = g.length > 3 && same(g[0], g[g.length - 1]);
      const item = furnitureKind(t);
      if (item) {
        const middle = Math.floor((g.length-1)/2), a = g[middle], b = g[middle+1];
        const c = closed && bbox(g); furniture.push({ kind: item, t, point: c ? [(c.x0+c.x1)/2, (c.z0+c.z1)/2] : [(a[0]+b[0])/2, (a[1]+b[1])/2] }); // (a closed way, a fountain's basin: its middle)
      }
      if ((kind || label) && closed) area(kind, g, [], t, el.id, label);
      else lines.push({ t, g, nodes: el.nodes });
    } else if (el.type === 'relation' && (kind || label)) {
      const outs = [], ins = [];
      for (const m of el.members || []) { if (m.type !== 'way' || !m.geometry) continue; const g = m.geometry.filter(Boolean).map(p => P(p.lat, p.lon)); if (g.length > 1) (m.role === 'inner' ? ins : outs).push(g); }
      const I = joinRings(ins);
      for (const o of joinRings(outs)) area(kind, o, I.filter(h => inPoly(h[0][0], h[0][1], o)), t, el.id, label);
    }
  }
  return { lines, polys, treePts, crossPts, curbCrossings, stopNodes, entranceNodes, signalPts, lampPts, landmarks, furniture, addressPoints, businesses };
}

// Textures, the flat ground layers (each with its own buffer, filled by the builders below) and the base ground plane.
// wear(material, kind) lets rain and snow onto them (world-kit.js weatherLook).
function cobbleTexture() {
  // One square metre of setts in staggered courses. Wrap the split stone across the tile edge.
  return makeTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#64615c';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 4; col++) {
      const shade = 144 + (row * 17 + col * 11) % 29;
      ctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
      const x = col * 32 + (row % 2) * 16 + 1;
      ctx.fillRect(x, row * 16 + 1, 30, 14);
      if (x + 30 > w) ctx.fillRect(x - w, row * 16 + 1, 30, 14);
    }
    speckle(ctx, w, h, 3800, 0.25, 1);
  });
}

const WORN = { gravel: 'ground', cobbles: 'road', road: 'road', parking: 'road', marks: 'mark', sidewalk: 'pave', paving: 'pave', paved: 'pave', water: null, rail: null }; // the rest: 'ground'
function groundLayers(scene, wear, terrain, aniso) {
  const noise = makeTex(256, 256, (x, w, h) => { x.fillStyle = '#dcdcdc'; x.fillRect(0, 0, w, h); speckle(x, w, h, 40000, 0.3); });
  const layer = (map, color, y, extra = {}) => new THREE.MeshStandardMaterial({ map, color, roughness: 1, side: THREE.DoubleSide, ...extra });
  // photo surfaces (building-fronts.js SURFACES) with their bump maps, laid at their real size (these layers' uv are metres)
  const shots = {}, photo = (key, color, extra = {}) => { const s = shots[key] ??= { map: photoTex(key, aniso), normalMap: photoNormal(key, aniso) }; return layer(s.map, color, 0, { normalMap: s.normalMap, normalScale: new THREE.Vector2(0.7, 0.7), ...extra }); };
  // [material, height]: flat layers are stacked a couple of millimetres apart so later ones win where they overlap
  const LAYERS = {
    resid: [photo('grass', '#95a96b'), 0.004], urban: [layer(noise, '#b3afa6'), 0.005], indus: [layer(noise, '#aaa79f'), 0.006], bare: [layer(noise, '#ad9f84'), 0.008],
    farm: [layer(noise, '#b3a774'), 0.01], sand: [layer(noise, '#d8c99c'), 0.012], park: [photo('grass', '#78a04e'), 0.014],
    scrub: [photo('grass', '#879859'), 0.016], forest: [layer(noise, '#55763a'), 0.018], pitch: [photo('grass', '#66a652'), 0.02],
    water: [ripple(new THREE.MeshStandardMaterial({ color: '#33607a', roughness: 0.06, metalness: 0.15, side: THREE.DoubleSide })), 0.024],
    rock: [layer(noise, '#9a958c'), 0.028], paving: [photo('pavement', '#edebe6', { roughness: 0.95 }), 0.03], parking: [photo('asphalt', '#56575a', { roughness: 0.9 }), 0.032],
    dirt: [layer(noise, '#b5a586'), 0.034], paved: [photo('pavement', '#e4e2dc', { roughness: 0.95 }), 0.036],
    ballast: [layer(noise, '#968e83'), 0.038], sleeper: [layer(null, '#6e665d', 0, { roughness: 0.9 }), 0.039],
    sidewalk: [photo('pavement', '#edebe6', { roughness: 0.95 }), 0.04], road: [photo('asphalt', '#5f6064', { roughness: 0.88 }), 0.05],
    gravel: [layer(null, '#bbaa91'), 0.051], cobbles: [layer(null, '#b3b0a8'), 0.052],
    marks: [new THREE.MeshStandardMaterial({ color: '#ecebe4', roughness: 0.55, side: THREE.DoubleSide }), 0.058],
    rail: [new THREE.MeshStandardMaterial({ color: '#a4a7ad', metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide }), 0.062]
  };
  for (const k in LAYERS) { const kind = k in WORN ? WORN[k] : 'ground'; if (kind) wear(LAYERS[k][0], kind); }
  const BUF = Object.fromEntries(Object.keys(LAYERS).map(k => [k, newBuf()]));
  // the base ground sits a few cm below the flat layers and is tiled, so it can't win the depth test against them far away
  // Dashes along a polyline: pieces `on` m long every `on + gap` m, `w` wide, centred `off` m left of the line.
  // ok(s, p) can veto a piece (p = [x, z, nx, nz]); gap 0 draws a continuous line made of pieces.
  function dashLine(g, cum, off, on, gap, w, ok, B = BUF.marks, y = LAYERS.marks[1]) {
    const total = cum[cum.length - 1], hw = w / 2; let seg = 0;
    const at = s => { while (seg < cum.length - 2 && cum[seg + 1] < s) seg++; const a = g[seg], b = g[seg + 1], L = (cum[seg + 1] - cum[seg]) || 1, dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, f = s - cum[seg]; return [a[0] + dx * f, a[1] + dz * f, -dz, dx]; };
    for (let s = gap ? 1.5 : 0; s < total - 0.05; s += on + gap) {
      const e = Math.min(total, s + on); if (gap && e < s + on) break;
      const p = at(s), q = at(e);
      if (!ok(s, p) || !ok(e, q)) continue;
      quad(B, [p[0] + p[2] * (off + hw), p[1] + p[3] * (off + hw)], [p[0] + p[2] * (off - hw), p[1] + p[3] * (off - hw)], [q[0] + q[2] * (off - hw), q[1] + q[3] * (off - hw)], [q[0] + q[2] * (off + hw), q[1] + q[3] * (off + hw)], y);
    }
  }
  const DECK = { road: newBuf(), gravel: newBuf(), cobbles: newBuf(), sidewalk: newBuf(), marks: newBuf(), paved: newBuf(), dirt: newBuf() }; // bridges: their own meshes, at the deck's height
  return { noise, LAYERS, BUF, DECK, TUN: { road: newBuf(), marks: newBuf() }, dashLine, levelWater: newBuf(), terrain };
}

// Sorts the lines into roads, paths, rivers, rails, barriers and coast; lays sea, rivers, paths, roads and junction
// corners into the ground layers; paints lane markings and stop lines.
function layRoads(lines, elements, stopNodes, { LAYERS, BUF, DECK, TUN, dashLine, levelWater, terrain }, footprints, curbCrossings, half) {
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
  for (const [a,b] of mappedStops(roads, layout.junctions, stopNodes)) {
    ribbon(BUF.marks, [a,b], 0.20, LAYERS.marks[1], false);
  }
  return { roads, paths, rivers, rows, rails, barriers, seas, layout, block, tunnels };
}

// Grid of road/path segments: roadAt(x, z) gives the nearest street and drivable street and how far outside them (m).
function roadLookup(roads, paths, rails, layout) {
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
function paintCrossings(paths, crossPts, { roadAt, onDrive }, { LAYERS, BUF, dashLine }) {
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
function layRailways(rails, { onDrive }, { LAYERS, BUF, dashLine }) {
  for (const r of rails) {
    const bridge = isBridge(r.t);
    for (const part of bridge ? runs(densify(r.g, 2), (x, z) => !onDrive(x, z, -0.5)) : [r.g]) {
      if (!r.tram) { ribbon(BUF.ballast, part, 1.7, LAYERS.ballast[1], false); dashLine(part, cumLen(part), 0, 0.26, 0.39, 2.6, () => true, BUF.sleeper, LAYERS.sleeper[1]); }
      for (const o of [0.72, -0.72]) ribbon(BUF.rail, offsetLine(part, o), 0.04, LAYERS.rail[1], false);
    }
  }
}

// walls, fences, hedges, guard rails, and railings along bridges (snow settles on the tops of walls and hedges)
function buildWalls(barriers, roads, paths, { onDrive, onOther, nearRail }, noise, mkMesh, wear, height, spanned) { // spanned(x, z): where a bridge structure has its own railings
  const SB = { p: [], n: [], c: [], uv: [] }, FB = { p: [], n: [], c: [], uv: [] };
  const BAR = { wall: [1.8, 0.3, '#b9ae9c'], retaining_wall: [1.1, 0.4, '#a29e95'], city_wall: [5, 1.6, '#a99f8c'], hedge: [1.4, 0.9, '#4f6b33'], guard_rail: [0.75, 0.06, '#a8acb0'], fence: [1.5, 0, '#5d6160'] };
  for (const { g, t } of barriers) {
    const d = BAR[t.barrier]; if (!d) continue;
    const h = Math.min(num(t.height) || d[0], 12), c = tagColor(t.colour) || matColor(WALL_MAT, t.material) || new THREE.Color(/wood/.test((t.fence_type || '') + (t.material || '')) ? '#7a5c40' : d[2]);
    for (const part of runs(densify(g, 3), (x, z) => !onDrive(x, z, -0.3))) { // gates and mapping slips stay off the roads
      if (t.barrier === 'fence') fenceStrip(FB, part, 0, h, c);
      else if (t.barrier === 'guard_rail') wallStrip(SB, part, d[1], 0.45, 0.75, c);
      else wallStrip(SB, part, d[1], 0, h, c);
    }
  }
  const railCol = new THREE.Color('#6b6f72');
  for (const r of roads.concat(paths)) if (isBridge(r.t) && r.type !== 'pier') {
    const off = r.hw + (r.walk ? 2.2 : 0) + 0.1;
    for (const sg of [1, -1]) for (const part of runs(densify(offsetLine(r.g, sg * off), 2), (x, z) => !spanned(x, z) && !onOther(x, z, r) && !nearRail(x, z))) fenceStrip(FB, part, 0, 1.1, railCol);
  }
  const fenceTex = makeTex(64, 64, (x) => { x.clearRect(0, 0, 64, 64); x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 6); x.fillRect(0, 52, 64, 5); for (let i = 0; i < 64; i += 8) x.fillRect(i + 3, 0, 2, 64); });
  for (const {p} of [SB,FB]) for (let i=0; i<p.length; i+=3) p[i+1] += height(p[i],p[i+2]);
  if (SB.p.length) mkMesh(SB, wear(new THREE.MeshStandardMaterial({ map: noise, vertexColors: true, roughness: 0.95 }), 'roof'), true);
  if (FB.p.length) mkMesh(FB, new THREE.MeshStandardMaterial({ map: fenceTex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 }), true);
}

// area lookup grid: parking/paving count as hard ground for the car; trees keep off these, water and pitches
function areaLookup(polys, seas, half) {
  const AG = 25, agrid = new Map(), LIM2 = half + 80, aPolys = polys.filter(p => ['parking', 'paving', 'water', 'pitch'].includes(p.kind)).concat(seas.map(s => ({ kind: 'water', ...s })));
  aPolys.forEach((p, i) => { const b = p.bb = bbox(p.outer); for (let ix = Math.floor(Math.max(b.x0, -LIM2) / AG); ix <= Math.floor(Math.min(b.x1, LIM2) / AG); ix++) for (let iz = Math.floor(Math.max(b.z0, -LIM2) / AG); iz <= Math.floor(Math.min(b.z1, LIM2) / AG); iz++) { const k = gkey(ix, iz); let L = agrid.get(k); if (!L) agrid.set(k, L = []); L.push(i); } });
  function areaAt(x, z, kinds) {
    const L = agrid.get(gkey(Math.floor(x / AG), Math.floor(z / AG))); if (!L) return null;
    for (const i of L) { const p = aPolys[i], b = p.bb; if (!kinds.includes(p.kind) || x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue; if (inPoly(x, z, p.outer) && !p.holes.some(h => inPoly(x, z, h))) return p.kind; }
    return null;
  }
  return areaAt;
}

// mapped trees, tree rows, and trees scattered over forests, scrub, parks and gardens (snow settles on the crowns)
function plantTrees(scene, treePts, rows, polys, { roadAt, nearRail }, areaAt, inBuilding, rand, half, lat) { // (tree-kinds.js: kind, size, crown and season from the tags)
  const trees = [], LIM = half + 60, within = (x, z) => Math.abs(x) < LIM && Math.abs(z) < LIM, season = leafSeason(lat), plant = (x, z, t, size) => trees.push(treeAt(x, z, treeShape(t, lat), season, size));
  const clear = (x, z) => { const r = roadAt(x, z); return !(r.any && r.ae < 1.2) && !inBuilding(x, z, 1) && !areaAt(x, z, NOTREE) && !nearRail(x, z); };
  const roomy = (x, z) => !inBuilding(x + 3, z, 1) && !inBuilding(x - 3, z, 1) && !inBuilding(x, z + 3, 1) && !inBuilding(x, z - 3, 1) && !(roadAt(x, z).ae < 2.5);
  for (const { p, t } of treePts) if (within(p[0], p[1])) plant(p[0], p[1], t, 0.8 + rand() * 0.5);
  for (const { g, t } of rows) for (let i = 0; i < g.length - 1; i++) { const a = g[i], b = g[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < L; s += 8) { const x = a[0] + (b[0] - a[0]) * s / L, z = a[1] + (b[1] - a[1]) * s / L; if (within(x, z)) plant(x, z, t, 0.8 + rand() * 0.4); } }
  const DENS = { forest: 45, scrub: 300, park: 220, resid: 650 }; // m² per tree; residential land gets scattered garden trees
  for (const p of polys.filter(p => DENS[p.kind]).sort((a, b) => (a.kind === 'resid') - (b.kind === 'resid'))) {
    if (trees.length > 7000) break;
    const B = bbox(p.outer), x0 = Math.max(B.x0, -LIM), x1 = Math.min(B.x1, LIM), z0 = Math.max(B.z0, -LIM), z1 = Math.min(B.z1, LIM);
    if (x1 <= x0 || z1 <= z0) continue;
    const fill = polyArea(p.outer) / Math.max(1, (B.x1 - B.x0) * (B.z1 - B.z0)), resid = p.kind === 'resid';
    const n = Math.min(2500, Math.round((x1 - x0) * (z1 - z0) * fill / DENS[p.kind]));
    for (let i = 0; i < n * 1.5 && trees.length < 7500; i++) {
      const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0);
      if (!inPoly(x, z, p.outer) || p.holes.some(h => inPoly(x, z, h)) || !clear(x, z) || (resid && !roomy(x, z))) continue;
      const conifer = p.t.leaf_type === 'needleleaved' || (p.t.leaf_type !== 'broadleaved' && rand() < (p.kind === 'forest' ? 0.45 : resid ? 0.15 : 0)); plant(x, z, { leaf_type: conifer ? 'needleleaved' : 'broadleaved', leaf_cycle: p.t.leaf_cycle }, resid ? 0.6 + rand() * 0.5 : 0.7 + rand() * 0.7);
    }
  }
  return trees;
}

// street lamps: posts along the streets; from dusk their heads glow and they throw pools of light (setLamps), and wet
// roads reflect them (wx: world-kit.js weatherLook)
// height(x, z): the ground; n: point lights that follow the lamps nearest the car (lampLight(x, z, dt)), so the car and street really light up
function streetLamps(scene, roads, { onDrive }, areaAt, inBuilding, wx, height, n = 0, half = HALF, pts = []) { // pts: the map's own lamps (lamp-posts.js), the rest spaced along the streets
  const glowTex = makeTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  glowTex.wrapS = glowTex.wrapT = THREE.ClampToEdgeWrapping;
  const lamps = mappedLamps(pts, roads, (x, z, wall) => Math.abs(x) <= half + 40 && Math.abs(z) <= half + 40 && !onDrive(x, z, -0.4) && (wall || !inBuilding(x, z, 1))), mapped = nearLamp(lamps), LG = 12, lgrid = new Map();
  const lampFree = (x, z) => { const i = Math.floor(x / LG), j = Math.floor(z / LG); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of lgrid.get(gkey(i + a, j + b)) || []) if (Math.hypot(p[0] - x, p[1] - z) < 12) return false; return true; };
  for (const r of roads) {
    if (['service', 'track', 'raceway', 'busway'].includes(r.type) || r.hw < 2.6) continue;
    const cum = cumLen(r.g), total = cum[cum.length - 1], wide = r.hw >= 4.5; let seg = 0, k = 0;
    for (let s = 10; s < total - 4 && lamps.length < 2500; s += wide ? 26 : 34, k++) {
      while (seg < cum.length - 2 && cum[seg + 1] < s) seg++;
      const a = r.g[seg], b = r.g[seg + 1], L = cum[seg + 1] - cum[seg] || 1, dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, f = s - cum[seg];
      const side = wide && k % 2 ? -1 : 1, nx = -dz * side, nz = dx * side, off = r.hw + (r.walk ? 0.9 : 0.45); // wide streets: staggered on both sides
      const x = a[0] + dx * f + nx * off, z = a[1] + dz * f + nz * off;
      if (Math.abs(x) > half + 40 || Math.abs(z) > half + 40 || onDrive(x, z, -0.4) || inBuilding(x, z, 1) || (!isBridge(r.t) && areaAt(x, z, ['water'])) || !lampFree(x, z) || mapped(x, z)) continue;
      lamps.push([x, z, -nx, -nz, isBridge(r.t) ? Infinity : undefined]); const kk2 = gkey(Math.floor(x / LG), Math.floor(z / LG)); let Lc = lgrid.get(kk2); if (!Lc) lgrid.set(kk2, Lc = []); Lc.push([x, z]);
    }
  }
  let setLamps = () => { }, lampLight = () => { };
  if (lamps.length) {
    const nL = lamps.length, metal = new THREE.MeshStandardMaterial({ color: 0x4a4e52, roughness: 0.5, metalness: 0.6 });
    const lampHead = new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: 0.4, emissive: 0xffd9a0, emissiveIntensity: 0 });
    const parts = [[new THREE.CylinderGeometry(0.06, 0.1, 7.4, 6).translate(0, 3.7, 0), metal], [new THREE.BoxGeometry(1.6, 0.09, 0.09).translate(0.8, 7.3, 0), metal], [new THREE.BoxGeometry(0.6, 0.13, 0.28).translate(1.5, 7.22, 0), lampHead]].map(([g, m]) => new THREE.InstancedMesh(g, m, nL));
    const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffaa4c, transparent: true, opacity: n ? 0.38 : 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), nL);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Z0 = new THREE.Matrix4().makeScale(0, 0, 0), pool = V(15, 1, 15), Y = V(0, 1, 0), I = new THREE.Quaternion(), gp = new Float32Array(nL * 3), WHITE = new THREE.Color(1, 1, 1);
    const TINT = { white: new THREE.Color(0.8, 1.02, 1.5), orange: new THREE.Color(1, 0.72, 0.42) }, tints = lamps.map(l => TINT[l[7]]); // (warm: the materials' own colour)
    lamps.forEach(([x, z, ax, az, lv, wall, s = 1], i) => { // lv: on a bridge's deck; wall: on a bracket, no post; s: size
      Q.setFromAxisAngle(Y, Math.atan2(-az, ax)); M.compose(V(x, height(x,z,lv), z), Q, V(s, s, s)); parts.forEach((m, k) => m.setMatrixAt(i, k || !wall ? M : Z0)); // arm points along (ax, az), over the road
      const hx = x + ax * 1.5 * s, hz = z + az * 1.5 * s; I.setFromUnitVectors(Y, V(height(hx-0.5,hz,lv)-height(hx+0.5,hz,lv), 1, height(hx,hz-0.5,lv)-height(hx,hz+0.5,lv)).normalize()); M.compose(V(hx, height(hx,hz,lv)+0.075, hz), I, pool); pools.setMatrixAt(i, M); if (tints[i]) pools.setColorAt(i, tints[i]); gp.set([hx, height(x,z,lv)+(LAMP_H-0.22)*s, hz], i * 3);
    });
    parts.forEach((m, i) => { m.castShadow = i < 2; m.receiveShadow = true; scene.add(m); }); // The glow round each lamp head: one camera-facing square per lamp, all in one draw. (Not points: the GPU drops a
    // point whole once its middle leaves the screen, and caps its size, so the lamp you drive under popped in and out.)
    // Drawn half a metre towards the eye so it doesn't cut into the head; bright enough to carry the night's bloom.
    const glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color(0xffd39a).multiplyScalar(4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), nL);
    glows.material.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);\nmvPosition.xy += transformed.xy; mvPosition.z += 0.5;\ngl_Position = projectionMatrix * mvPosition;'); };
    glows.frustumCulled = false; glows.name = 'lamp_glows';
    for (let i = 0; i < nL; i++) { glows.setMatrixAt(i, M.makeTranslation(gp[i * 3], gp[i * 3 + 1], gp[i * 3 + 2])); if (tints[i]) glows.setColorAt(i, tints[i]); }
    pools.renderOrder = 1; scene.add(pools, glows);
    // The lights stay in the scene, at 0 by day, so their number never changes and nothing recompiles at dusk. Each frame
    // the nearest n lamps are weighed by how near they are, fading out towards the first one left out (geom.js
    // rankFade): a lamp about to drop is already dark and one coming in starts dark, so handing a light to the next lamp
    // shows nothing (it used to fade a light out and in at every hand-over, which flickered). A light keeps its lamp
    // while the lamp stays among the nearest.
    // Each light sits inside its lamp's head (and the end of the arm), so every face of them is turned away from it: hung
    // 0.3 m under the head it lit the head's underside some 40× past the night bloom's threshold, a thin white strip that
    // shimmered in the half-size bloom as the car moved (the nearest lamp flickering).
    const lights = Array.from({ length: Math.min(n, nL) }, () => { const l = new THREE.PointLight(0xffc68a, 0, 26, 2); l.position.set(0, -50, 0); scene.add(l); return { l, at: -1 }; });
    let on = false, px = Infinity, pz = 0, cand = [];
    lampLight = (x, z) => {
      if (!lights.length) return;
      if (Math.hypot(x - px, z - pz) > 4) { px = x; pz = z; const d = i => (gp[i * 3] - x) ** 2 + (gp[i * 3 + 2] - z) ** 2; cand = [...Array(nL).keys()].sort((a, b) => d(a) - d(b)).slice(0, lights.length + 4); }
      const ranked = cand.map(i => [i, Math.hypot(gp[i * 3] - x, gp[i * 3 + 2] - z)]).sort((a, b) => a[1] - b[1]), w = rankFade(ranked.map(r => r[1]), lights.length);
      const chosen = ranked.slice(0, lights.length).map(r => r[0]);
      for (const L of lights) if (!chosen.includes(L.at)) L.at = -1;
      for (const i of chosen) if (!lights.some(L => L.at === i)) { const L = lights.find(L => L.at === -1); L.at = i; L.l.position.set(gp[i * 3], gp[i * 3 + 1] + 0.19, gp[i * 3 + 2]); L.l.color.set(0xffc68a).multiply(tints[i] || WHITE); }
      for (const L of lights) { const r = chosen.indexOf(L.at); L.l.intensity = on && r >= 0 ? 86 * w[r] : 0; }
    };
    // (the heads stay under the night bloom's threshold: far off they're smaller than a pixel and winked in the glow;
    // the halo comes from the glow sprites, which never get that small)
    setLamps = v => { on = v; lampHead.emissiveIntensity = v ? 1.4 : 0; pools.visible = glows.visible = v; wx.lit(v); };
    wx.lamps(gp);
  }
  return { setLamps, glowTex, lamps, lampLight };
}


// Test a proposed sign against nearby tree trunks and lamp posts as well as the terrain.
function signClearance(trees, lamps, { roadAt, nearRail }, areaAt, inBuilding) {
  const grid = new Map(), cell = 5;
  for (const p of [...trees, ...lamps]) {
    const key = gkey(Math.floor(p[0] / cell), Math.floor(p[1] / cell));
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(p);
  }
  return (x, z, allowRoad = false) => {
    if ((!allowRoad && roadAt(x, z).ae < 0.3) || inBuilding(x, z, 1) || inBuilding(x, z, 2.6) ||
        areaAt(x, z, ['water']) || nearRail(x, z)) return false;
    const ix = Math.floor(x / cell), iz = Math.floor(z / cell);
    for (let i = ix-1; i <= ix+1; i++) for (let j = iz-1; j <= iz+1; j++) {
      for (const p of grid.get(gkey(i,j)) || []) if ((p[0]-x)**2 + (p[1]-z)**2 < 1.5**2) return false;
    }
    return true;
  };
}
