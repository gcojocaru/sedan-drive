// The 3D world built from a place's OpenStreetMap elements: ground layers, sea, roads and markings, crossings, railways,
// walls and fences, buildings (buildings.js), trees and street lamps, plus the lookups the game drives on (roadAt,
// areaAt, inBuilding). buildWorld() runs one builder per feature, in an order that later ones depend on: the roads'
// builders are in world-roads.js, the walls, trees and street lamps in world-street.js. The surfaces that face the sky
// can be made wet or snowy afterwards (setGround).
import * as THREE from 'three';
import { seeded, same, joinRings, inPoly, bbox, newBuf, quad, ribbon, densify, runs, gkey, segDist, splitByTile } from './geom.js';
import { fillPoly, makeTex, speckle, weatherLook, bakeShade, ripple } from './world-kit.js';
import { shadeGrid } from './canyon-shade.js';
import { buildBuildings, buildingFootprints, photoTex, photoNormal } from './buildings.js';
import { isGroundBusiness } from './shopfronts.js';
import { isUnderground, regionOf } from './building-fronts.js';
import { signStyle, placeSigns } from './road-signs.js';
import { landmarkName, planSigns } from './sign-layout.js';
import { furnitureKind, planFurniture } from './street-furniture.js';
import { addFurniture } from './furniture-mesh.js'; import { addStreetAds } from './ad-mesh.js';
import { addSignMeshes, addRoadSigns } from './sign-mesh.js';
import { countryCode } from './road-layout.js';
import { addBridgeStructures } from './bridge-mesh.js';
import { levelWaters } from './water-levels.js';
import { bridgeDecks, dryDecks, onLevel } from './bridge-decks.js';
import { addTunnels } from './tunnel-mesh.js';
import { drapeSurface } from './terrain-surface.js';
import { curbRiseAt, planKerbs, kerbRise } from './curb-block.js';
import { addCurbBlock, addKerbs, kerbMaterial } from './curb-mesh.js';
import { planCovers } from './street-covers.js';
import { addCovers } from './cover-mesh.js';
import { renderRoadsideTrees } from './roadside-trees.js';
import { isBridge, layRoads, roadLookup, paintCrossings, layRailways, TYPE_LABEL } from './world-roads.js';
import { camPosts, buildWalls, plantTrees, streetLamps, signClearance } from './world-street.js';
import { HALF } from './osm-query.js';
export { TYPE_LABEL };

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


export const HARD = ['parking', 'paving']; // ground the car keeps its road speed on

// elements: an Overpass reply's elements; (lat0, lon0) becomes the origin. say(text) shows progress and waits for a repaint.
// setGround(wet, snow) (0–1 each, from weather.js groundOf) wets roads, roofs and ground or lays snow on them;
// reflectLamps(x, z), called as the camera moves, lets the lit street lamps nearest it glint in wet roads; reflectTraffic(on, pick),
// called every frame, does the same for traffic's lamps and signals (world-kit.js weatherLook moving); trafficBeams(k, pick), every
// frame, the pools of light traffic's headlights throw on the road, wet or dry (weatherLook beams).
// terrain: terrain.js loadTerrain() (or nothing: flat); q: { lampLights, facadeDepth, aniso, rooftops, kerbs, facadeParts }: how many street lamps near the car
// really light it, whether windows are set back with rooms behind them, and the photo surfaces' anisotropic filtering, and how near balconies, sills and shutters show (quality.js)
export async function buildWorld(elements, lat0, lon0, scene, say, terrain, { lampLights = 0, facadeDepth = false, treeDetail = 68, half = HALF, aniso = 4, rooftops = true, kerbs = true, facadeParts = null } = {}, finishCorner) {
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
  const { roads, paths, rivers, rows, rails, barriers, seas, layout, block, tunnels, rules } = layRoads(lines, elements, { stops: stopNodes, signals: signalPts, style: signStyle(countryCode(elements), regionOf(countryCode(elements)).name) }, G, footprints.ground, curbCrossings, half);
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
  const { blds, inBuilding, frontMat, wallMat, shopLabels, nearParts } = buildBuildings(footprints, entranceNodes, roadAt, mkMesh, wear, landHeight, countryCode(elements), facadeDepth, roads, shade, businesses, aniso, rooftops, facadeParts && scene);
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
  const traffic = placeSigns(rules.signs, signFree, signs.map(s => [s.x, s.z])); addRoadSigns(scene, traffic, standHeight, rules.style); // (stop, give way, speed, one way)
  const lightFront = await finishCorner?.({ scene, road: LAYERS.road[0], markings: LAYERS.marks[0], wear, height: landHeight, buildings: polys });
  return { updateTrees: (x, z) => { updateTrees(x, z); parkedPaint.near(x, z); if (facadeParts) nearParts(x, z, facadeParts.reach); }, driveHeight, manholes: covers.manholes, rails, curbBlock: block, roads, paths, rivers, polys, seas, blds, trees, addressPoints, nB, layout, signalPts, crossPts, roadAt, areaAt, inBuilding, furnitureHit: hit, furniture: objects, parkingBay: bay, frontMat, wallMat, setLamps: on => { setLamps(on); lightFront?.(on); ads.lit(on); }, setGround: wx.set, flow: wx.tick, reflectLamps: wx.follow, reflectTraffic: wx.moving, trafficBeams: wx.beams, glowTex, parkedPaint, posts: camPosts(trees, lamps, signs, traffic), lampLight };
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
      if (tags.highway === 'stop' || tags.highway === 'give_way') stopNodes.push({ id: el.id, p, tags });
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

