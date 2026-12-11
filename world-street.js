// The things along the streets, built for world.js buildWorld(): walls, fences, hedges and bridge railings (buildWalls),
// trees (plantTrees), street lamps that glow and light the car (streetLamps), where a sign has room (signClearance) and
// what the chase camera keeps out of (camPosts).
import * as THREE from 'three';
import { rankFade, inPoly, polyArea, bbox, offsetLine, cumLen, densify, runs, wallStrip, fenceStrip, gkey } from './geom.js';
import { makeTex, num, tagColor, matColor, WALL_MAT } from './world-kit.js';
import { mappedLamps, nearLamp, LAMP_H } from './lamp-posts.js';
import { treeShape, treeAt, leafSeason } from './tree-kinds.js';
import { isBridge } from './world-roads.js';
import { HALF } from './osm-query.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const NOTREE = ['parking', 'paving', 'water', 'pitch']; // trees keep off these

// what the chase camera keeps out of, as geom.js pointGrid points [x, z, r, y0, y1]: tree trunks (not the crowns, which
// overhang the lanes), lamp posts, and sign posts and boards (sign-mesh.js: boards up to 3.6 m wide, about 2.6 m up)
export function camPosts(trees, lamps, signs, poles = []) {
  const o = trees.map(t => [t[0], t[1], 0.24 * t[2], 0, 3.2 * t[2]]).concat(lamps.map(l => [l[0], l[1], 0.12, 0, 7.4]));
  for (const { x, z, dx, dz } of signs) { o.push([x, z, 0.08, 0, 2.6]); for (let a = -1.6; a < 1.7; a += 0.4) o.push([x + dx * a, z + dz * a, 0.25, 2.1, 3.1]); }
  for (const { x, z } of poles) o.push([x, z, 0.08, 0, 2.7]); // (traffic signs)
  return o;
}

// walls, fences, hedges, guard rails, and railings along bridges (snow settles on the tops of walls and hedges)
export function buildWalls(barriers, roads, paths, { onDrive, onOther, nearRail }, noise, mkMesh, wear, height, spanned) { // spanned(x, z): where a bridge structure has its own railings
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

// mapped trees, tree rows, and trees scattered over forests, scrub, parks and gardens (snow settles on the crowns)
export function plantTrees(scene, treePts, rows, polys, { roadAt, nearRail }, areaAt, inBuilding, rand, half, lat) { // (tree-kinds.js: kind, size, crown and season from the tags)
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
export function streetLamps(scene, roads, { onDrive }, areaAt, inBuilding, wx, height, n = 0, half = HALF, pts = []) { // pts: the map's own lamps (lamp-posts.js), the rest spaced along the streets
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
export function signClearance(trees, lamps, { roadAt, nearRail }, areaAt, inBuilding) {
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
