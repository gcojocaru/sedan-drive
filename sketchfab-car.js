// A car model downloaded from Sketchfab, returned in the same shape as buildCar() so the drive code can use it:
// +X forward, +Z right, the axles centred on the origin, the wheels as groups named wheel_front_R … that spin about
// their Z. Models vary a lot, so the loader measures the car instead of trusting its size or axes: it turns the long
// axis to X, finds the wheel nodes by name, scales the wheelbase to the game's 2.63 m, centres the axles, and gives
// the body a paint material and the lamps their own emissive ones. `def` (car-catalog.js) can override any guess.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { cornerHubs } from './wheel-corners.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BOX = new THREE.Box3(), CENTRE = new THREE.Vector3(), SIZE = new THREE.Vector3();
const WHEEL = /wheel|tyre|tire/i, NOT_WHEEL = /steering|spare/i;
const WHEEL_PART = /tyre|tire|rim|wheel|caliper|disc|disk|brake|hub/i;
const PAINT = /body|paint|exterior|carro/i, NOT_PAINT = /glass|window|tire|tyre|wheel|rim(?!ar)|chrome|metal|light|lamp|brake|interior|leather|seat|carpet|plastic|grill|trim|under|mirror/i;
const GLASS = /glass|window|windscreen|windshield|screen/i;
const LAMP = /light|lamp|led|projector|headlight|headlamp/i;
const RED = /red|tail|brake|turn|signal|indicator|reverse/i;
const UP = new THREE.Vector3(0, 1, 0), Y180 = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
const FRONT_NAME = /(^|[_\s-])f[lr]($|[_\s-])|front/i, REAR_NAME = /(^|[_\s-])r[lr]($|[_\s-])|rear|back/i;

const tris = o => (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
const centreOf = o => BOX.setFromObject(o).getCenter(CENTRE.clone());

// The topmost nodes whose names say wheel (a wheel group is taken whole; the tire meshes inside it are not listed too).
function wheelNodes(root) {
  const out = [];
  (function walk(o) {
    if (o !== root && WHEEL.test(o.name) && !NOT_WHEEL.test(o.name)) { out.push(o); return; }
    for (const c of o.children) walk(c);
  })(root);
  return out;
}

// Models often hang the tyre, rim and brake off a corner group named for the corner (the Skoda's `FL` holds
// `FL_negru_0`, `FL_rims_0`, `FL_wheel.0_0`), and only one of them says wheel. When the parent is that kind of
// container — every mesh child at the same hub — take it whole, so the rim turns with the tyre.
function hubOf(n) {
  const p = n.parent;
  if (!p || p.isMesh || p.isScene) return n;
  const meshes = p.children.filter(c => c.isMesh);
  if (meshes.length < 2) return n;
  const c = centreOf(n);
  return meshes.every(o => centreOf(o).distanceTo(c) < 0.2) ? p : n;
}

// One wheel group per corner, with the nodes that shared that corner moved under it.
function splitWheels(car, model) {
  const nodes = [...new Set(wheelNodes(model).map(hubOf))], hubs = [];
  for (const n of nodes) { const c = centreOf(n); if (!hubs.some(h => h.c.distanceTo(c) < 0.12)) hubs.push({ c, nodes: [n] }); else hubs.find(h => h.c.distanceTo(c) < 0.12).nodes.push(n); }
  const corners = cornerHubs(hubs.map(h => h.c)); // (the one nearest each outer corner: not a steering wheel or spare named one too)
  if (!corners) return null; // (a model with one mesh for all four wheels: it drives, its wheels just don't turn)
  car.updateMatrixWorld(true);
  for (const k in corners) {
    const h = hubs[corners[k]];
    // (the model's own wheels already face outwards, so the group is not turned round; car.spinSign spins them all the
    // same way about the car's Z axis, which is the axle whichever way the model had it)
    const g = new THREE.Group(); g.name = 'wheel_' + k; g.position.copy(h.c); car.add(g);
    car.updateMatrixWorld(true);
    for (const n of h.nodes) g.attach(n);
    car.updateMatrixWorld(true);
  }
  return Object.keys(corners);
}

// Some models have one wheel and name their four suspension points (the Dacia): copy the wheel onto each.
function copyWheels(car, m, spec) {
  const source = m.getObjectByName(spec.copy); if (!source || !spec.at) return;
  m.updateMatrixWorld(true);
  const q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  source.getWorldQuaternion(q); source.getWorldScale(s);
  const copies = [];
  for (const name of spec.at) {
    const at = m.getObjectByName(name); if (!at) continue;
    at.getWorldPosition(p);
    const copy = source.clone(true); copy.name = 'wheel_copy';
    copy.matrix.compose(p, /right/i.test(name) ? Y180.clone().multiply(q) : q, s);
    copy.matrix.decompose(copy.position, copy.quaternion, copy.scale); copy.matrixWorld.copy(copy.matrix);
    m.attach(copy); copies.push(copy);
  }
  if (!copies.length) return;
  source.parent?.remove(source);
}

// Models with all four wheels in one mesh per material (the Volvo): split the triangles into the four corners by
// where their middle lies, and give each corner a wheel group. Only for materials that name a wheel part, and only
// when the material spans both sides and both axles, so a single spare wheel is left alone.
function splitWheelMeshes(car) {
  const meshes = [], box = new THREE.Box3();
  car.traverse(o => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some(x => x && WHEEL_PART.test(x.name))) { meshes.push(o); box.expandByObject(o); }
  });
  if (!meshes.length) return null;
  const size = box.getSize(new THREE.Vector3());
  if (size.x < 1 || size.z < 1) return null; // (one wheel, not all four)
  const midX = (box.min.x + box.max.x) / 2, midZ = (box.min.z + box.max.z) / 2;
  const buckets = {}, v = new THREE.Vector3();
  for (const mesh of meshes) {
    mesh.updateMatrixWorld(true);
    const g = mesh.geometry, pos = g.attributes.position, index = g.index, tris = (index ? index.count : pos.count) / 3, groups = {};
    for (let t = 0; t < tris; t++) {
      let cx = 0, cz = 0;
      const ids = [0, 1, 2].map(k => index ? index.getX(t * 3 + k) : t * 3 + k);
      for (const i of ids) { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); cx += v.x; cz += v.z; }
      const key = (cx / 3 > midX ? 'front_' : 'rear_') + (cz / 3 > midZ ? 'R' : 'L');
      (groups[key] ||= []).push(...ids);
    }
    for (const key in groups) {
      const ids = groups[key], geo = new THREE.BufferGeometry();
      for (const name in g.attributes) {
        const a = g.attributes[name], out = new Float32Array(ids.length * a.itemSize);
        for (let i = 0; i < ids.length; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.array[ids[i] * a.itemSize + c];
        geo.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
      }
      geo.applyMatrix4(mesh.matrixWorld); geo.computeBoundingBox();
      const bucket = (buckets[key] ||= { parts: [], box: new THREE.Box3() });
      bucket.parts.push({ geo, material: mesh.material, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow });
      bucket.box.union(geo.boundingBox);
    }
    mesh.parent?.remove(mesh);
  }
  const keys = Object.keys(buckets); if (!keys.length) return null;
  for (const key in buckets) {
    const { parts, box } = buckets[key], hub = box.getCenter(new THREE.Vector3());
    const group = new THREE.Group(); group.name = 'wheel_' + key; group.position.copy(hub); car.add(group);
    for (const part of parts) {
      part.geo.translate(-hub.x, -hub.y, -hub.z);
      const piece = new THREE.Mesh(part.geo, part.material); piece.castShadow = part.castShadow; piece.receiveShadow = part.receiveShadow; group.add(piece);
    }
  }
  return keys;
}

// A model can put every lamp lens in one mesh (the Mazda's `Index_0_2_SS` holds the head and tail lamps): split its
// triangles across the middle of the car and left from right, so each lamp can have its own material and glow.
function splitLampMesh(o) {
  o.updateMatrixWorld(true);
  const g = o.geometry, pos = g.attributes.position, index = g.index, count = (index ? index.count : pos.count) / 3, groups = {}, v = new THREE.Vector3();
  for (let t = 0; t < count; t++) {
    const ids = [0, 1, 2].map(k => index ? index.getX(t * 3 + k) : t * 3 + k);
    let cx = 0, cz = 0;
    for (const i of ids) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); cx += v.x; cz += v.z; }
    const key = (cx > 0 ? 'head_' : 'tail_') + (cz > 0 ? 'R' : 'L');
    (groups[key] ||= []).push(...ids);
  }
  const out = [];
  for (const key in groups) {
    const ids = groups[key], geo = new THREE.BufferGeometry();
    for (const name in g.attributes) {
      const a = g.attributes[name], array = new Float32Array(ids.length * a.itemSize);
      for (let i = 0; i < ids.length; i++) for (let c = 0; c < a.itemSize; c++) array[i * a.itemSize + c] = a.array[ids[i] * a.itemSize + c];
      geo.setAttribute(name, new THREE.BufferAttribute(array, a.itemSize, a.normalized));
    }
    const piece = new THREE.Mesh(geo, o.material);
    piece.name = `${o.name}_${key}`;
    piece.position.copy(o.position); piece.quaternion.copy(o.quaternion); piece.scale.copy(o.scale);
    piece.castShadow = o.castShadow; piece.receiveShadow = o.receiveShadow;
    o.parent.add(piece); out.push(piece);
  }
  o.parent?.remove(o);
  return out;
}

export async function loadGlbCar(url, def = {}) {
  const m = (await new GLTFLoader().loadAsync(url)).scene;
  m.traverse(o => { // transmission would re-render the whole city for every pane of glass
    const mats = o.isMesh ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const mat of mats) if (mat && 'transmission' in mat) mat.transmission = 0;
  });
  const car = new THREE.Group(); car.name = def.id || 'car'; car.add(m);
  m.updateMatrixWorld(true);
  if (def.wheels) copyWheels(car, m, def.wheels); // (a model with one wheel and four suspension points)
  m.updateMatrixWorld(true);

  // long axis to X, then the front to +X (from the wheel names, else def.front)
  BOX.setFromObject(m).getSize(SIZE);
  if (SIZE.z > SIZE.x * 1.05) { m.rotation.y = Math.PI / 2; m.updateMatrixWorld(true); }
  let nodes = wheelNodes(m), frontX = 0;
  const hints = nodes.map(n => ({ n, front: FRONT_NAME.test(n.name), rear: REAR_NAME.test(n.name), c: centreOf(n) }));
  const fronts = hints.filter(h => h.front && !h.rear), rears = hints.filter(h => h.rear && !h.front);
  if (fronts.length && rears.length) frontX = fronts.reduce((s, h) => s + h.c.x, 0) / fronts.length - rears.reduce((s, h) => s + h.c.x, 0) / rears.length;
  else frontX = def.front ?? 1;
  if (frontX < 0) { m.rotation.y += Math.PI; m.updateMatrixWorld(true); nodes = wheelNodes(m); }

  // scale to the game's car length and put the wheel bottoms on y = 0 (models disagree about their units)
  BOX.setFromObject(m).getSize(SIZE); if (SIZE.x > 0.1) m.scale.multiplyScalar(4.6 / SIZE.x);
  m.updateMatrixWorld(true);

  // centre the axles (or the whole car) on the origin, and the wheels' contact patch on the ground
  const cs = nodes.length >= 4 ? nodes.map(n => centreOf(n)) : [centreOf(m)];
  const x0 = (Math.min(...cs.map(p => p.x)) + Math.max(...cs.map(p => p.x))) / 2;
  const z0 = (Math.min(...cs.map(p => p.z)) + Math.max(...cs.map(p => p.z))) / 2;
  m.position.x -= x0; m.position.z -= z0;
  BOX.setFromObject(m); m.position.y -= BOX.min.y;
  m.updateMatrixWorld(true);

  // the paint: the body material (or the largest material that isn't trim, glass, wheels or lamps). A model whose
  // names don't say body (the Skoda's `primary`, the Mazda's `Paint_Color`) names them in its catalog entry, which
  // wins even when the name looks like trim (`primary` contains `rim`).
  const re = s => s ? new RegExp(s, 'i') : null;
  const paintRe = re(def.paint), glassRe = re(def.glass), headRe = re(def.head), tailRe = re(def.tail), reverseRe = re(def.reverse), brakeRevRe = re(def.brakeRev);
  const meshes = []; m.traverse(o => o.isMesh && meshes.push(o));
  // (one material for the lamps at both ends — the Mazda's `Index_0_2_SS` — is split so each end can have its own)
  if (def.head && def.head === def.tail && headRe) {
    for (const o of [...meshes]) {
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || !headRe.test(mat.name)) continue;
      meshes.splice(meshes.indexOf(o), 1);
      for (const piece of splitLampMesh(o)) meshes.push(piece);
    }
  }
  const byMat = new Map();
  for (const o of meshes) { const mat = Array.isArray(o.material) ? o.material[0] : o.material; if (mat) byMat.set(mat, (byMat.get(mat) || 0) + tris(o)); }
  let bases = [...byMat.keys()].filter(x => paintRe ? paintRe.test(x.name) : !NOT_PAINT.test(x.name) && PAINT.test(x.name));
  if (!bases.length) { const one = [...byMat.entries()].filter(([x]) => !NOT_PAINT.test(x.name) && !GLASS.test(x.name) && !WHEEL.test(x.name)).sort((a, b) => b[1] - a[1])[0]?.[0]; if (one) bases = [one]; }
  const paints = bases.map(base => { const m = base.clone(); m.name = 'car_paint'; Object.assign(m, { transparent: false, opacity: 1, depthWrite: true }); return m; });
  if (!paints.length) paints.push(new THREE.MeshPhysicalMaterial({ name: 'car_paint', color: def.colour ?? 0x8a1a22, roughness: 0.35, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.12 }));
  paints.forEach((m, i) => { const base = bases[i]; if (base) for (const o of meshes) if (o.material === base) o.material = m; });
  const paint = paints[0];

  // head, tail and reverse lamps: the names the model calls a lamp, split by the half of the car the mesh is in,
  // or the exact materials its catalog entry names
  const lamp = (name, colour) => { const mat = new THREE.MeshStandardMaterial({ name, color: 0xdddddd, roughness: 0.25, metalness: 0, emissive: new THREE.Color(colour), emissiveIntensity: 0 }); return mat; };
  let headMat = null, tailMat = null, revMat = null, brakeRevMat = null; const heads = [];
  for (const o of meshes) {
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!mat || mat === paint) continue;
    const front = centreOf(o).x > 0;
    const named = headRe && tailRe && (headRe.test(mat.name) || tailRe.test(mat.name));
    // (when the entry names both lamp materials, the end each mesh is at wins: an entry can turn a model round, so
    // the lamps follow the driving nose rather than the names the exporter gave them)
    const combo = brakeRevRe ? brakeRevRe.test(mat.name) : false; // (one lens shared by the brake and reverse lights)
    const reverse = !combo && (reverseRe ? reverseRe.test(mat.name) : false);
    const head = !combo && (named ? front : headRe ? headRe.test(mat.name) : LAMP.test(mat.name) && !RED.test(mat.name) && front);
    const tail = !combo && (named ? !front : tailRe ? tailRe.test(mat.name) : LAMP.test(mat.name) && (RED.test(mat.name) || /tail|rear/i.test(mat.name)) && !front);
    const isHead = head && !reverse, isTail = tail && !reverse;
    if (!isHead && !isTail && !reverse && !combo) continue;
    const made = combo ? (brakeRevMat ||= lamp('brake_reverse_lamp', 0xff2010))
      : isHead ? (headMat ||= lamp('headlamp_bulb', 0xfff1d6)) : isTail ? (tailMat ||= lamp('tail_lamp', 0xff2010)) : (revMat ||= lamp('reverse_lamp', 0xffffff));
    made.map ||= mat.map; made.emissiveMap ||= mat.map; o.material = made;
    if (isHead) heads.push(o);
  }
  headMat ||= lamp('headlamp_bulb', 0xfff1d6); tailMat ||= lamp('tail_lamp', 0xff2010);

  // the glass stays transparent but is never transmission, which would re-render the city every frame
  let glass = null; const glassMats = new Map(), glasses = [];
  for (const o of meshes) {
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!mat || mat === paint || /blur/i.test(mat.name)) continue;
    if (!(glassRe ? glassRe.test(mat.name) : GLASS.test(mat.name) || mat.transparent && mat.opacity < 0.99)) continue;
    let g = glassMats.get(mat);
    if (!g) { g = mat.clone(); Object.assign(g, { transmission: 0, transparent: true, opacity: 0.45, depthWrite: false }); glassMats.set(mat, g); glasses.push(g); }
    o.material = g; glass ||= g;
  }

  // headlamp beams from the model's own nose and width
  BOX.setFromObject(car).getSize(SIZE);
  const nose = BOX.max.x - 0.12;
  let high = Math.min(0.9, Math.max(0.45, BOX.max.y * 0.35)), side = Math.max(0.45, SIZE.z * 0.28);
  const hs = heads.map(o => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));
  if (hs.length) { // (the beams and glows go where the model's own head lamps are, not at a guessed height)
    high = Math.min(0.95, Math.max(0.4, hs.reduce((s, p) => s + p.y, 0) / hs.length));
    const z = Math.max(...hs.map(p => Math.abs(p.z)));
    if (z > 0.25) side = Math.min(BOX.max.z * 0.9, z);
  }
  const lights = { low: [], high: [], fog: [] };
  const spot = (pos, tgt, angle, pen) => { const l = new THREE.SpotLight(0xfff2dc, 0, 0, angle, pen, 2); l.position.copy(pos); l.target.position.copy(tgt); car.add(l, l.target); return l; };
  for (const s of [1, -1]) {
    lights.low.push(spot(V(nose, high, s * side), V(9, 0, s * side * 1.4), 0.5, 0.75));
    lights.high.push(spot(V(nose, high + 0.02, s * side), V(20, 0.4, s * side * 0.8), 0.3, 0.6));
  }

  // the wheels come last: the paint and lamps were found on the model's own materials. Named wheel nodes first;
  // failing that, split the wheel materials that hold all four wheels.
  if (!splitWheels(car, m)) splitWheelMeshes(car);
  m.updateMatrixWorld(true);
  car.updateMatrixWorld(true);

  // the car's own outline for collisions (as BODY in drive-core.js) and its wheel radius for the spin
  BOX.setFromObject(car);
  const bx0 = BOX.min.x + 0.05, bx1 = BOX.max.x - 0.05, bz0 = Math.min(-0.4, BOX.min.z + 0.05), bz1 = Math.max(0.4, BOX.max.z - 0.05);
  const body = [[bx1, bz1], [bx1, bz0], [0, bz1 + 0.02], [0, bz0 - 0.02], [bx0, bz1], [bx0, bz0]];
  const ys = ['front_R', 'front_L', 'rear_R', 'rear_L'].map(k => car.getObjectByName('wheel_' + k)).filter(Boolean).map(w => w.position.y);
  const wheelRadius = ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 0.308;
  return { car, paint, paints, headMat, tailMat, cbrakeMat: tailMat, revMat: revMat || {}, brakeRevMat, fogMat: {}, lights, extraLights: [], IN: new THREE.Group(), glass, glasses, lensClear: null, body, wheelRadius, wheelSpin: -1, noInside: !!def.noInside };
}
