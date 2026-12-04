import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const FA = 1.32, RA = -1.31; // front and rear axle x (m)
export function buildCar() {
const car = new THREE.Group(); car.name = 'sedan';
const name = (m, n) => (m.name = n, m);
const Std = (n, color, r, m = 0, extra = {}) => name(new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, ...extra }), n);
const Phys = (n, o) => name(new THREE.MeshPhysicalMaterial(o), n);
const flakeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { const v = 90 + Math.random() * 80 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * 256, Math.random() * 256, 1, 1); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); return t; })();
const paint = Phys('paint_red', { color: 0x7a0f1c, roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.1 }); // (a mirror-sharp coat turned lamps and the sun into blinding points)
const glass = Phys('glass', { color: 0x141b1f, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.55, envMapIntensity: 1.3, clearcoat: 1, clearcoatRoughness: 0.05 });
const lensClear = Phys('lens_clear', { color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.22 });
const plastic = Std('black_plastic', 0x1a1b1d, 0.72);
const rubber = Std('tire_rubber', 0x161616, 0.9, 0, { side: THREE.DoubleSide });
const steel = Std('wheel_cover_silver', 0xc9cdd2, 0.28, 0.75, { side: THREE.DoubleSide });
const chrome = Std('chrome', 0xeeeeee, 0.1, 1);
const fabric = Std('seat_fabric', 0x2c2d31, 0.95);
const dash = Std('dashboard', 0x1f2023, 0.8);
const white = Std('plate_white', 0xf2f2ee, 0.5);
const Lamp = (n, color, emissive) => Std(n, color, 0.25, 0, { emissive, emissiveIntensity: 0 });
const headMat = Lamp('headlamp_bulb', 0xe8e8e8, 0xfff1d6);
const fogMat = Lamp('foglamp', 0xdadada, 0xfff4e2);
const tailMat = Lamp('tail_brake_lens', 0x6d0a10, 0xff1414);
const cbrakeMat = Lamp('center_brake_lens', 0x5a0a0e, 0xff1414);
const revMat = Lamp('reverse_lens', 0xd8d8d8, 0xffffff);
const turnL = Lamp('turn_lens_L', 0xb7701c, 0xff8a00), turnR = Lamp('turn_lens_R', 0xb7701c, 0xff8a00);
const domeMat = Lamp('dome_lamp', 0xd0d0d0, 0xfff0d8);

const add = (n, geo, mat, x = 0, y = 0, z = 0, parent = car) => { const m = new THREE.Mesh(geo, mat); m.name = n; m.position.set(x, y, z); parent.add(m); return m; };
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const Y0 = 1.0, Y1 = 1.47, K = 0.18;
const f = y => 1 - K * clamp((y - Y0) / (Y1 - Y0), 0, 1);
function taper(g) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * f(p.getY(i))); p.needsUpdate = true; g.computeVertexNormals(); return g; }
const poly = pts => { const s = new THREE.Shape(); s.moveTo(...pts[0]); pts.slice(1).forEach(p => s.lineTo(...p)); return s; };
const ext = (shape, depth, bt = 0, bs = 0) => new THREE.ExtrudeGeometry(shape, { depth, curveSegments: 32, bevelEnabled: bt > 0, bevelThickness: bt, bevelSize: bs, bevelSegments: 6 });
function strut(n, a, b, r, mat) { const len = a.distanceTo(b); const m = add(n, new THREE.CylinderGeometry(r, r, len, 16), mat); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); return m; }

// ---------- Lower body ----------
const AR = 0.385, AY = 0.31, NOSE = 0.10;
// x of the painted nose surface at height y, lateral z (matches body_lower profile + deformation)
let FRONT = [];
function profX(y) { const P = FRONT; if (y <= P[0][1]) return P[0][0];
  for (let i = 1; i < P.length; i++) if (P[i][1] >= y) { const a = P[i - 1], b = P[i], t = (y - a[1]) / ((b[1] - a[1]) || 1); return a[0] + (b[0] - a[0]) * t; }
  return P[P.length - 1][0]; }
function faceX(y, z) {
  let x = profX(y) + 0.002;
  const az = Math.abs(z); x -= NOSE * Math.min(1, az / 0.87) ** 4 * Math.min(1, Math.max(0, (x - 1.75) / 0.45)) ** 1.5;
  if (az > 0.80) x -= 0.05 * (1 - Math.sqrt(Math.max(0, 1 - ((az - 0.80) / 0.07) ** 2)));
  return x;
}
// body-side cross-section: tuck-under at sill, roll-in at shoulder, flare around arches
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function sideIn(x, y) {
  y = Math.min(y, 1.01);
  const d = y < 0.72 ? 0.035 * ((0.72 - y) / 0.42) ** 2 : 0.045 * ((y - 0.72) / 0.28) ** 2;
  let fl = 0; for (const ax of [FA, RA]) { const r = Math.hypot(x - ax, y - AY); fl = Math.max(fl, 0.016 * sstep(AY - 0.2, AY + 0.1, y) * Math.exp(-(((r - 0.48) / 0.15) ** 2))); }
  return (d - fl) * sstep(2.02, 1.80, x) * sstep(-2.08, -1.86, x);
}
function subdiv(g, L = 0.13) {
  const n = g.index ? g.toNonIndexed() : g, P = n.attributes.position.array, out = [];
  const go = (a, b, c, d = 0) => {
    const ab = a.distanceTo(b), bc = b.distanceTo(c), ca = c.distanceTo(a), m = Math.max(ab, bc, ca);
    if (m <= L || d > 14) { out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); return; }
    if (m === ab) { const k = a.clone().lerp(b, 0.5); go(a, k, c, d + 1); go(k, b, c, d + 1); }
    else if (m === bc) { const k = b.clone().lerp(c, 0.5); go(a, b, k, d + 1); go(a, k, c, d + 1); }
    else { const k = c.clone().lerp(a, 0.5); go(a, b, k, d + 1); go(k, b, c, d + 1); }
  };
  const moves = (a, b, c) => [a, b, c].some(v => Math.abs(v.z) > 0.55 && v.x > -2.1 && v.x < 2.05);
  for (let i = 0; i < P.length; i += 9) { const a = V(P[i], P[i + 1], P[i + 2]), b = V(P[i + 3], P[i + 4], P[i + 5]), c = V(P[i + 6], P[i + 7], P[i + 8]); moves(a, b, c) ? go(a, b, c) : out.push(...P.slice(i, i + 9)); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); return o;
}
// smooth normals across shared positions, keep creases sharper than ~55deg
function smoothNormals(g, deg = 55) {
  const P = g.attributes.position.array, T = P.length / 9, fn = new Float32Array(T * 3), fu = new Float32Array(T * 3), map = new Map(), cs = Math.cos(deg * Math.PI / 180);
  const key = i => `${Math.round(P[i] * 1e4)},${Math.round(P[i + 1] * 1e4)},${Math.round(P[i + 2] * 1e4)}`;
  for (let t = 0; t < T; t++) { const o = t * 9, ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz) || 1;
    fn.set([nx, ny, nz], t * 3); fu.set([nx / l, ny / l, nz / l], t * 3);
    for (let k = 0; k < 3; k++) { const kk = key(o + k * 3); let a = map.get(kk); if (!a) map.set(kk, a = []); a.push(t); } }
  const N = new Float32Array(P.length);
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { const list = map.get(key(t * 9 + k * 3)); let x = 0, y = 0, z = 0;
    for (const f of list) if (fu[t * 3] * fu[f * 3] + fu[t * 3 + 1] * fu[f * 3 + 1] + fu[t * 3 + 2] * fu[f * 3 + 2] > cs) { x += fn[f * 3]; y += fn[f * 3 + 1]; z += fn[f * 3 + 2]; }
    const l = Math.hypot(x, y, z) || 1; N.set([x / l, y / l, z / l], t * 9 + k * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}
function bend(g0) { const g = subdiv(g0), p = g.attributes.position, A = p.array, side = new Int8Array(p.count);
  for (let i = 0; i < p.count; i += 3) { const o = i * 3, ax = A[o + 3] - A[o], ay = A[o + 4] - A[o + 1], az = A[o + 5] - A[o + 2], bx = A[o + 6] - A[o], by = A[o + 7] - A[o + 1], bz = A[o + 8] - A[o + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz) || 1; if (Math.abs(nz / l) > 0.9) side[i] = side[i + 1] = side[i + 2] = nz > 0 ? 1 : -1; }
  const W = z => sstep(0.55, 0.80, Math.abs(z));
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), w = W(z); if (w) p.setZ(i, z - Math.sign(z) * w * sideIn(p.getX(i), p.getY(i))); }
  p.needsUpdate = true; smoothNormals(g); const N = g.attributes.normal, e = 0.005;
  for (let i = 0; i < p.count; i++) { if (!side[i]) continue; const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = W(z), sz = Math.sign(z) || 1;
    const sx = w * (sideIn(x + e, y) - sideIn(x - e, y)) / (2 * e), sy = w * (sideIn(x, y + e) - sideIn(x, y - e)) / (2 * e), f = side[i] * sz > 0 ? 1 : -1, l = Math.hypot(sx, sy, 1);
    N.setXYZ(i, f * sx / l, f * sy / l, f * sz / l); }
  N.needsUpdate = true; return g; }
const sideZ = (x, y, off = 0.8735) => off - sideIn(x, y);
const FLOOR = 0.36, FW = 0.70, BH = -1.30, RN = 0.42, RA0 = Math.asin((FLOOR - AY) / RN), RA1 = Math.acos((BH - RA) / RN);
{
  const s = new THREE.Shape();
  s.moveTo(-2.12, 0.28);
  s.lineTo(RA - AR, 0.28); s.absarc(RA, AY, AR, Math.PI, 0, true);
  s.lineTo(FA - AR, 0.28); s.absarc(FA, AY, AR, Math.PI, 0, true);
  s.lineTo(2.06, 0.26); s.quadraticCurveTo(2.15, 0.30, 2.15, 0.46);
  s.lineTo(2.115, 0.79); s.quadraticCurveTo(2.07, 0.86, 1.84, 0.875);
  s.quadraticCurveTo(1.3, 0.93, 0.70, 0.97);
  s.lineTo(FW, FLOOR); s.lineTo(RA + RN * Math.cos(RA0), FLOOR); s.absarc(RA, AY, RN, RA0, RA1, false);
  s.lineTo(BH, 0.992); s.lineTo(-1.80, 1.01);
  s.quadraticCurveTo(-2.10, 1.00, -2.14, 0.90);
  s.lineTo(-2.16, 0.55); s.quadraticCurveTo(-2.16, 0.30, -2.12, 0.28);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.60, steps: 48, curveSegments: 32, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 6 }); g.translate(0, 0, -0.80);
  { const p = g.attributes.position, pr = new Map();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); if (Math.abs(p.getZ(i)) < 1e-4 && x > 1.85 && y > 0.27 && y < 0.9) pr.set(y.toFixed(5), [x, y]); }
    FRONT = [...pr.values()].sort((a, b) => a[1] - b[1]).filter((q, i, A) => !i || q[1] - A[i - 1][1] > 1e-5);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (x > 1.75) p.setX(i, x - NOSE * Math.min(1, Math.abs(p.getZ(i)) / 0.87) ** 4 * Math.min(1, (x - 1.75) / 0.45) ** 1.5); } }
  add('body_lower', bend(g), paint);
  const ds = new THREE.Shape(); ds.moveTo(FW, FLOOR); ds.lineTo(FW, 0.97); ds.lineTo(-1.25, 0.99); ds.lineTo(BH, 0.992); ds.lineTo(BH, AY + RN * Math.sin(RA1)); ds.absarc(RA, AY, RN, RA1, RA0, true); ds.closePath();
  for (const sd of [1, -1]) { const g2 = ext(ds, 0.02, 0.025, 0.02); g2.translate(0, 0, sd > 0 ? 0.826 : -0.846); add(`door_shell_${sd > 0 ? 'R' : 'L'}`, bend(g2), paint); }
}

// ---------- Greenhouse: glass volume + painted roof/pillars ----------
const CW = 0.70, CB = 0.07, capZ = CW + CB;
const cabinShape = () => { const s = new THREE.Shape(); s.moveTo(0.92, 0.90); s.lineTo(0.72, 1.0); s.lineTo(-0.02, 1.455); s.quadraticCurveTo(-0.55, 1.50, -1.04, 1.46); s.lineTo(-1.64, 1.01); s.lineTo(-1.74, 0.90); s.closePath(); return s; };
{ const g = ext(cabinShape(), CW * 2, CB, CB * 0.7); g.translate(0, 0, -CW); taper(g); add('glasshouse', g, glass); }
{ // roof skin
  const s = new THREE.Shape(); s.moveTo(-0.0, 1.461); s.quadraticCurveTo(-0.55, 1.506, -1.06, 1.466);
  s.lineTo(-1.01, 1.425); s.quadraticCurveTo(-0.55, 1.462, -0.05, 1.425); s.closePath();
  const g = ext(s, CW * 2, CB + 0.004, CB * 0.7 + 0.004); g.translate(0, 0, -CW); taper(g); add('roof', g, paint);
}
const winFront = [[0.60, 1.05], [-0.01, 1.41], [-0.40, 1.43], [-0.40, 1.05]];
const winRear = [[-0.49, 1.05], [-0.49, 1.43], [-0.86, 1.435], [-1.00, 1.41], [-1.28, 1.18], [-1.28, 1.05]];
const winQtr = [[-1.35, 1.05], [-1.35, 1.12], [-1.48, 1.05]];
for (const side of [1, -1]) {
  const sfx = side > 0 ? 'R' : 'L';
  const s = cabinShape(); s.holes.push(poly(winFront), poly(winRear), poly(winQtr));
  const g = ext(s, 0.012); g.translate(0, 0, side > 0 ? capZ + 0.001 : -capZ - 0.013); taper(g); add(`window_frame_${sfx}`, g, paint);
  const bp = ext(poly([[-0.395, 1.05], [-0.395, 1.43], [-0.495, 1.43], [-0.495, 1.05]]), 0.006); bp.translate(0, 0, side > 0 ? capZ + 0.013 : -capZ - 0.019); taper(bp); add(`b_pillar_trim_${sfx}`, bp, plastic);
  for (const pts of [winFront, winRear]) { // black window seals along beltline
    const sl = B(Math.abs(pts[0][0] - pts[pts.length - 1][0]) + 0.02, 0.018, 0.02); add(`belt_seal_${sfx}`, sl, plastic, (pts[0][0] + pts[pts.length - 1][0]) / 2, 1.045, side * (capZ * f(1.045) + 0.01));
  }
  // A and C pillar edges
  const zA = y => side * (CW + 0.03) * f(y);
  strut(`a_pillar_${sfx}`, V(0.73 + 0.012, 1.0 + 0.02, zA(1.0)), V(-0.02 + 0.012, 1.455 + 0.02, zA(1.455)), 0.042, paint);
  strut(`c_pillar_${sfx}`, V(-1.04 - 0.015, 1.46 + 0.018, zA(1.46)), V(-1.64 - 0.015, 1.01 + 0.018, zA(1.01)), 0.045, paint);
}

// ---------- Interior ----------
const IN = new THREE.Group(); IN.name = 'interior'; car.add(IN);
const fabricTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 3000; i++) { const v = 60 + Math.random() * 150 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * 128 | 0, Math.random() * 128 | 0, 2, 2); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9); return t; })();
const iDark = Std('trim_dark', 0x3a3c40, 0.7);
const iWheel = Std('steering_grey', 0x46494e, 0.62);
const iLight = Std('trim_light', 0x9c9fa3, 0.68);
const iMid = Std('trim_mid', 0x6b6e73, 0.7);
const carpet = Std('carpet', 0x2b2c2f, 1);
const headlinerMat = Std('headliner', 0xc3c2bc, 0.95);
const seatSide = Std('seat_bolster', 0x7c7f84, 0.88);
const seatIns = Std('seat_insert', 0xa2a5a9, 0.95, 0, { bumpMap: fabricTex, bumpScale: 1.5 });
const gaugeFace = Std('gauge_face', 0xeceae4, 0.35, 0, { emissive: 0xffffff, emissiveIntensity: 0 });
const needleMat = Std('gauge_needle', 0xd0262d, 0.4, 0, { emissive: 0xff2020, emissiveIntensity: 0.2 });
const radioMat = Std('radio_black', 0x151618, 0.35);
const radioDisp = Std('radio_display', 0x0e1a22, 0.25, 0, { emissive: 0x6fc3ff, emissiveIntensity: 0 });
const hazardMat = Std('hazard_button', 0xb3121b, 0.4);
const ia = (n, g, m, x = 0, y = 0, z = 0, p = IN) => add(n, g, m, x, y, z, p);
const sI = (n, a, b, r, m) => { const s = strut(n, a, b, r, m); car.remove(s); IN.add(s); return s; };
function rbox(w, h, d, r) {
  const b = Math.max(0.001, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002));
  const W = w - 2 * b, H = h - 2 * b, rc = Math.max(0.0005, Math.min(b, W / 2 - 0.0005, H / 2 - 0.0005));
  const s = new THREE.Shape(), x0 = -W / 2, y0 = -H / 2, x1 = W / 2, y1 = H / 2;
  s.moveTo(x0 + rc, y0); s.lineTo(x1 - rc, y0); s.quadraticCurveTo(x1, y0, x1, y0 + rc); s.lineTo(x1, y1 - rc); s.quadraticCurveTo(x1, y1, x1 - rc, y1);
  s.lineTo(x0 + rc, y1); s.quadraticCurveTo(x0, y1, x0, y1 - rc); s.lineTo(x0, y0 + rc); s.quadraticCurveTo(x0, y0, x0 + rc, y0);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 6 });
  g.translate(0, 0, -(d - 2 * b) / 2); return g;
}
function vent(parent, x, y, z, r) {
  ia('air_vent_ring', new THREE.TorusGeometry(r, 0.008, 12, 40).rotateY(Math.PI / 2), iDark, x, y, z, parent);
  ia('air_vent_core', new THREE.CircleGeometry(r - 0.004, 32).rotateY(-Math.PI / 2), radioMat, x + 0.004, y, z, parent);
  ia('air_vent_vane', B(0.006, 0.008, (r - 0.006) * 2), iMid, x - 0.002, y, z, parent);
  ia('air_vent_vane', B(0.006, (r - 0.006) * 2, 0.008), iMid, x - 0.002, y, z, parent);
}
// shell trim
ia('floor_carpet', B(1.60, 0.012, 1.56), carpet, -0.15, 0.418, 0);
ia('footwell_carpet', B(0.01, 0.16, 1.50), carpet, 0.643, 0.49, 0);
ia('rear_seat_riser', B(0.12, 0.16, 1.50), carpet, -0.84, 0.48, 0);
{ const s = new THREE.Shape(); s.moveTo(-0.06, 1.365); s.quadraticCurveTo(-0.55, 1.40, -1.0, 1.365); s.lineTo(-1.0, 1.353); s.quadraticCurveTo(-0.55, 1.388, -0.06, 1.353); s.closePath();
  const g = ext(s, 1.49); g.translate(0, 0, -0.745); taper(g); ia('headliner', g, headlinerMat); }
for (const s of [1, -1]) {
  const sfx = s > 0 ? 'R' : 'L';
  sI(`a_pillar_trim_${sfx}`, V(0.70, 1.035, s * 0.70 * f(1.035)), V(-0.04, 1.37, s * 0.70 * f(1.37)), 0.032, iLight);
  sI(`c_pillar_trim_${sfx}`, V(-1.03, 1.36, s * 0.66 * f(1.36)), V(-1.52, 1.06, s * 0.72 * f(1.06)), 0.05, iLight);
  ia(`b_pillar_trim_upper_${sfx}`, rbox(0.10, 0.34, 0.03, 0.01), iLight, -0.445, 1.20, s * (capZ * f(1.20) - 0.03)).rotation.x = -s * 0.287;
  ia(`b_pillar_trim_lower_${sfx}`, rbox(0.10, 0.62, 0.04, 0.012), iMid, -0.445, 0.72, s * 0.78);
  ia(`door_card_front_${sfx}`, rbox(1.04, 0.625, 0.05, 0.012), iLight, 0.12, 0.7225, s * 0.775);
  ia(`door_card_rear_${sfx}`, rbox(0.74, 0.625, 0.05, 0.012), iLight, -0.86, 0.7225, s * 0.775);
  ia(`door_top_trim_front_${sfx}`, rbox(1.04, 0.035, 0.065, 0.012), iDark, 0.12, 1.035, s * 0.77);
  ia(`door_top_trim_rear_${sfx}`, rbox(0.74, 0.035, 0.065, 0.012), iDark, -0.86, 1.035, s * 0.77);
  ia(`armrest_front_${sfx}`, rbox(0.48, 0.05, 0.075, 0.02), iMid, 0.0, 0.72, s * 0.715);
  ia(`armrest_rear_${sfx}`, rbox(0.34, 0.045, 0.06, 0.018), iMid, -0.92, 0.73, s * 0.722);
  for (const x of [0.40, -0.62]) {
    ia(`door_handle_recess_${sfx}`, rbox(0.13, 0.055, 0.012, 0.005), iDark, x, 0.86, s * 0.746);
    ia(`door_handle_inner_${sfx}`, rbox(0.09, 0.016, 0.016, 0.006), chrome, x, 0.86, s * 0.74);
  }
  ia(`door_speaker_${sfx}`, new THREE.CylinderGeometry(0.072, 0.072, 0.008, 40).rotateX(Math.PI / 2), radioMat, 0.42, 0.53, s * 0.746);
  ia(`door_speaker_ring_${sfx}`, new THREE.TorusGeometry(0.075, 0.007, 10, 40), iMid, 0.42, 0.53, s * 0.744);
  ia(`window_switch_${sfx}`, B(0.05, 0.012, 0.03), iDark, 0.12, 0.749, s * 0.705);
}
// dashboard
const padShape = cl => { const s = new THREE.Shape(); s.moveTo(0.72, 0.925); s.lineTo(0.72, 1.03);
  if (cl) { s.quadraticCurveTo(0.60, 1.035, 0.50, 1.025); s.lineTo(0.47, 0.93); s.lineTo(0.31, 0.915); }
  else { s.quadraticCurveTo(0.50, 1.035, 0.37, 1.005); s.quadraticCurveTo(0.27, 0.985, 0.272, 0.93); }
  s.lineTo(0.31, 0.905); s.closePath(); return s; };
for (const [n, z0, z1, cl] of [['dash_pad_outer', -0.742, -0.5725, 0], ['dash_pad_cluster', -0.5725, -0.1675, 1], ['dash_pad_main', -0.1675, 0.742, 0]]) {
  const g = ext(padShape(cl), z1 - z0 - 0.024, 0.012, 0.01); g.translate(0, 0, z0 + 0.012); ia(n, g, iDark);
}
{ const s = new THREE.Shape(); s.moveTo(0.64, 0.93); s.lineTo(0.315, 0.905); s.quadraticCurveTo(0.30, 0.80, 0.32, 0.70); s.quadraticCurveTo(0.34, 0.58, 0.42, 0.55); s.lineTo(0.64, 0.52); s.closePath();
  const g = ext(s, 1.46, 0.012, 0.012); g.translate(0, 0, -0.73); ia('dash_lower', g, iLight); }
{ const s = new THREE.Shape(); s.absellipse(0, 0, 0.215, 0.185, 0, Math.PI, false); s.absellipse(0, 0, 0.19, 0.16, Math.PI, 0, true); s.closePath();
  const g = ext(s, 0.15, 0.008, 0.006); g.rotateY(Math.PI / 2); ia('instrument_hood', g, iDark, 0.28, 0.91, -0.37);
  const bp = new THREE.Shape(); bp.absellipse(0, 0, 0.19, 0.16, 0, Math.PI, false); bp.closePath();
  const bg = ext(bp, 0.008); bg.rotateY(Math.PI / 2); ia('cluster_backplate', bg, radioMat, 0.428, 0.91, -0.37); }
{ const cg = new THREE.Group(); cg.name = 'instrument_cluster'; cg.position.set(0.42, 0.995, -0.37); IN.add(cg);
  const faceGeo = new THREE.CircleGeometry(0.05, 48).rotateY(-Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(0.053, 0.005, 10, 48).rotateY(Math.PI / 2);
  const ticks = [];
  for (const zc of [-0.08, 0.08]) for (let k = 0; k <= 12; k++) { const an = (225 - k * 22.5) * Math.PI / 180, L = k % 2 ? 0.006 : 0.011, rr = 0.046 - L / 2;
    const t = new THREE.BoxGeometry(0.002, L, 0.0022); t.applyMatrix4(new THREE.Matrix4().makeTranslation(-0.003, Math.sin(an) * rr, zc + Math.cos(an) * rr).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2 - an))); ticks.push(t); }
  ia('gauge_ticks', mergeGeos(ticks), radioMat, 0, 0, 0, cg);
  const needleGeo = B(0.002, 0.042, 0.003).translate(0, 0.015, 0);
  for (const [n, zc, an] of [['tachometer', -0.08, 205], ['speedometer', 0.08, 225]]) {
    ia(`${n}_face`, faceGeo, gaugeFace, 0, 0, zc, cg);
    ia(`${n}_ring`, ringGeo, chrome, -0.004, 0, zc, cg);
    ia(`${n}_needle`, needleGeo, needleMat, -0.005, 0, zc, cg).rotation.x = Math.PI / 2 - an * Math.PI / 180;
    ia(`${n}_hub`, new THREE.CylinderGeometry(0.007, 0.007, 0.006, 20).rotateZ(Math.PI / 2), iDark, -0.007, 0, zc, cg);
  }
  ia('cluster_lcd', B(0.004, 0.032, 0.05), radioDisp, -0.002, -0.025, 0, cg); }
{ const tilt = new THREE.Group(); tilt.name = 'steering_wheel'; tilt.position.set(0.14, 0.90, -0.37); tilt.rotation.z = -0.42; IN.add(tilt);
  const w = new THREE.Group(); w.name = 'steering_wheel_face'; w.rotation.y = -Math.PI / 2; tilt.add(w);
  ia('steering_rim', new THREE.TorusGeometry(0.185, 0.019, 18, 80), iWheel, 0, 0, 0, w);
  ia('airbag_pad', new THREE.SphereGeometry(0.1, 40, 24), iWheel, 0, -0.012, 0.03, w).scale.set(1.0, 0.78, 0.36);
  ia('airbag_pad_base', rbox(0.21, 0.16, 0.04, 0.03), iDark, 0, -0.012, 0.005, w);
  for (const an of [Math.PI + 0.22, -0.22, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42]) ia('steering_spoke', rbox(0.11, 0.042, 0.02, 0.008), iWheel, Math.cos(an) * 0.125, Math.sin(an) * 0.125, 0.008, w).rotation.z = an;
  ia('steering_column', new THREE.CylinderGeometry(0.03, 0.034, 0.26, 20).rotateZ(Math.PI / 2), iDark, 0.13, 0, 0, tilt);
  ia('column_shroud', rbox(0.20, 0.095, 0.11, 0.025), iDark, 0.19, -0.025, 0, tilt); }
{ const g = new THREE.Group(); g.name = 'center_stack'; g.position.set(0.36, 0.70, 0); g.rotation.z = 0.098; IN.add(g);
  const FX = -0.05;
  ia('stack_panel', rbox(0.10, 0.42, 0.27, 0.012), iLight, 0, 0, 0, g);
  ia('stack_bezel', rbox(0.01, 0.25, 0.235, 0.004), iMid, FX - 0.002, 0.03, 0, g);
  for (const z of [-0.075, 0.075]) vent(g, FX - 0.004, 0.165, z, 0.038);
  ia('hazard_switch', B(0.012, 0.02, 0.032), hazardMat, FX - 0.008, 0.112, 0, g);
  ia('radio', rbox(0.024, 0.085, 0.205, 0.004), radioMat, FX - 0.012, 0.045, 0, g);
  ia('radio_display', B(0.004, 0.024, 0.085), radioDisp, FX - 0.025, 0.06, 0.02, g);
  { const bt = []; for (let i = 0; i < 6; i++) bt.push(B(0.006, 0.012, 0.022).translate(FX - 0.026, 0.026, -0.0625 + i * 0.025)); ia('radio_buttons', mergeGeos(bt), iMid, 0, 0, 0, g); }
  ia('radio_knob', new THREE.CylinderGeometry(0.012, 0.012, 0.012, 20).rotateZ(Math.PI / 2), iMid, FX - 0.028, 0.06, -0.065, g);
  for (const z of [-0.075, 0, 0.075]) { ia('hvac_knob', new THREE.CylinderGeometry(0.024, 0.026, 0.024, 32).rotateZ(Math.PI / 2), iDark, FX - 0.012, -0.065, z, g); ia('hvac_knob_grip', B(0.006, 0.034, 0.006), iMid, FX - 0.025, -0.065, z, g); }
  ia('stack_pocket', rbox(0.014, 0.06, 0.17, 0.005), radioMat, FX - 0.002, -0.15, 0, g); }
for (const s of [1, -1]) vent(IN, 0.296, 0.86, s * 0.665, 0.036);
ia('glovebox_lid', rbox(0.02, 0.15, 0.40, 0.01), iLight, 0.303, 0.74, 0.40);
ia('glovebox_handle', rbox(0.014, 0.022, 0.09, 0.006), iDark, 0.292, 0.79, 0.40);
// console, shifter, handbrake, pedals
ia('center_console', rbox(1.0, 0.11, 0.26, 0.03), iMid, -0.08, 0.465, 0);
ia('shifter_surround', rbox(0.17, 0.014, 0.15, 0.005), iDark, 0.17, 0.523, 0);
ia('shifter_boot', new THREE.CylinderGeometry(0.014, 0.058, 0.10, 28), iDark, 0.17, 0.575, 0);
ia('shift_lever', new THREE.CylinderGeometry(0.009, 0.009, 0.10, 12), iMid, 0.165, 0.67, 0).rotation.z = 0.1;
ia('shift_knob', new THREE.SphereGeometry(0.029, 28, 18), iWheel, 0.159, 0.728, 0).scale.set(1, 1.12, 1);
{ const hb = new THREE.Group(); hb.name = 'handbrake'; hb.position.set(-0.30, 0.525, 0); hb.rotation.z = 0.3; IN.add(hb);
  ia('handbrake_lever', rbox(0.25, 0.03, 0.045, 0.012), iDark, 0.12, 0.012, 0, hb);
  ia('handbrake_grip', rbox(0.11, 0.038, 0.052, 0.016), iWheel, 0.19, 0.014, 0, hb);
  ia('handbrake_button', new THREE.CylinderGeometry(0.009, 0.009, 0.012, 16).rotateZ(Math.PI / 2), iMid, 0.25, 0.014, 0, hb);
  ia('handbrake_slot', rbox(0.16, 0.01, 0.06, 0.004), radioMat, 0.07, -0.003, 0, hb); }
for (const [n, z, w] of [['clutch_pedal', -0.49, 0.06], ['brake_pedal', -0.38, 0.075], ['accelerator_pedal', -0.27, 0.05]]) {
  ia(n, rbox(0.018, 0.08, w, 0.006), iDark, 0.555, 0.50, z).rotation.z = 0.5;
  ia(n + '_arm', B(0.012, 0.13, 0.012), iDark, 0.585, 0.585, z);
}
// seats
for (const s of [1, -1]) {
  const g = new THREE.Group(); g.name = `front_seat_${s > 0 ? 'R' : 'L'}`; g.position.set(-0.24, 0.418, s * 0.37); IN.add(g);
  ia('seat_rails', B(0.40, 0.05, 0.34), iDark, -0.02, 0.025, 0, g);
  ia('seat_base', rbox(0.48, 0.08, 0.50, 0.025), seatSide, 0.0, 0.09, 0, g);
  ia('seat_cushion_insert', rbox(0.42, 0.06, 0.30, 0.025), seatIns, 0.01, 0.145, 0, g).rotation.z = 0.05;
  for (const zz of [0.2, -0.2]) ia('seat_cushion_bolster', rbox(0.46, 0.085, 0.10, 0.035), seatSide, 0.0, 0.15, zz, g).rotation.z = 0.05;
  const bk = new THREE.Group(); bk.name = 'seat_back'; bk.position.set(-0.22, 0.15, 0); bk.rotation.z = 0.24; g.add(bk);
  ia('seat_back_shell', rbox(0.10, 0.56, 0.50, 0.03), seatSide, -0.015, 0.29, 0, bk);
  ia('seat_back_insert', rbox(0.06, 0.48, 0.30, 0.025), seatIns, 0.03, 0.28, 0, bk);
  for (const zz of [0.2, -0.2]) ia('seat_back_bolster', rbox(0.12, 0.50, 0.10, 0.04), seatSide, 0.02, 0.27, zz, bk);
  ia('headrest', rbox(0.09, 0.165, 0.26, 0.035), seatSide, -0.01, 0.70, 0, bk);
  for (const zz of [0.07, -0.07]) ia('headrest_post', new THREE.CylinderGeometry(0.006, 0.006, 0.09, 10), chrome, -0.01, 0.59, zz, bk);
}
{ const g = new THREE.Group(); g.name = 'rear_bench'; IN.add(g);
  ia('rear_cushion', rbox(0.46, 0.12, 1.46, 0.04), seatSide, -1.0, 0.60, 0, g);
  for (const z of [-0.44, 0, 0.44]) ia('rear_cushion_insert', rbox(0.40, 0.03, z ? 0.40 : 0.32, 0.012), seatIns, -0.99, 0.665, z, g);
  const bk = new THREE.Group(); bk.name = 'rear_seat_back'; bk.position.set(-1.20, 0.64, 0); bk.rotation.z = 0.22; g.add(bk);
  ia('rear_back', rbox(0.12, 0.46, 1.44, 0.04), seatSide, -0.03, 0.23, 0, bk);
  for (const z of [-0.44, 0, 0.44]) ia('rear_back_insert', rbox(0.03, 0.38, z ? 0.40 : 0.32, 0.012), seatIns, 0.035, 0.22, z, bk);
  for (const z of [-0.44, 0.44]) ia('rear_headrest', rbox(0.08, 0.10, 0.24, 0.03), seatSide, -0.03, 0.50, z, bk); }
ia('parcel_shelf', B(0.28, 0.012, 1.52), iDark, -1.44, 1.052, 0);
for (const z of [-0.45, 0.45]) ia('rear_speaker', new THREE.CylinderGeometry(0.07, 0.07, 0.006, 32), radioMat, -1.46, 1.06, z);
ia('dome_lamp', B(0.12, 0.012, 0.08), domeMat, -0.40, 1.364, 0);
ia('center_brake_light', B(0.03, 0.025, 0.28), cbrakeMat, -1.12, 1.385, 0);
const cabinFill = new THREE.PointLight(0xfff4e8, 0, 2.6, 2); cabinFill.name = 'cabin_fill'; cabinFill.position.set(-0.2, 1.25, 0); car.add(cabinFill);

// ---------- Wheels ----------
const alloy = Std('alloy_polished', 0xf2f4f7, 0.16, 0.85, { envMapIntensity: 1.6 });
const alloyDark = Std('alloy_barrel', 0x6a6e74, 0.4, 0.9, { side: THREE.DoubleSide });
const treadMat = Std('tire_tread', 0x131313, 0.95);
const sidewallMat = Std('tire_sidewall', 0x1c1c1d, 0.7, 0, { side: THREE.DoubleSide });
const discMat = Std('brake_disc', 0x8d9093, 0.45, 0.8);
const caliperMat = Std('brake_caliper', 0x2b2d31, 0.5, 0.3);
const WR = 0.308;
function mergeGeos(list) {
  const pos = [], nor = [];
  for (const g of list) { const n = g.index ? g.toNonIndexed() : g; for (const v of n.attributes.position.array) pos.push(v); for (const v of n.attributes.normal.array) nor.push(v); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
const toZ = g => g.rotateX(Math.PI / 2);
const lathe = (pts, seg = 72) => toZ(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg));
// carcass: bead, bulging sidewall, rim protector ridge, shoulder, tread base
const carcassGeo = lathe([[0.204, -0.086], [0.214, -0.094], [0.222, -0.096], [0.226, -0.1], [0.232, -0.1], [0.25, -0.102], [0.275, -0.1], [0.29, -0.094], [0.298, -0.084], [0.3, -0.07], [0.3, 0.07], [0.298, 0.084], [0.29, 0.094], [0.275, 0.1], [0.25, 0.102], [0.232, 0.1], [0.226, 0.1], [0.222, 0.096], [0.214, 0.094], [0.204, 0.086]], 96);
// directional tread blocks
function treadGeo(sign) {
  const N = 60, parts = [];
  const ribs = [{ zc: 0.0235, w: 0.034, len: 0.025, a: 0.5, r0: 0.298, h: 0.01 }, { zc: 0.069, w: 0.036, len: 0.027, a: 0.18, r0: 0.294, h: 0.012 }];
  for (let i = 0; i < N; i++) {
    const th = i / N * Math.PI * 2;
    for (const rb of ribs) for (const zs of [1, -1]) {
      const g = new THREE.BoxGeometry(rb.len, rb.h, rb.w);
      const off = zs > 0 ? 0 : 0.5 * (Math.PI * 2 / N); // stagger halves
      const m = new THREE.Matrix4().makeRotationZ(th + off)
        .multiply(new THREE.Matrix4().makeTranslation(0, rb.r0 + rb.h / 2, zs * rb.zc))
        .multiply(new THREE.Matrix4().makeRotationY(sign * zs * rb.a));
      g.applyMatrix4(m); parts.push(g);
    }
  }
  return mergeGeos(parts);
}
const treadA = treadGeo(1), treadB = treadGeo(-1);
// rim
const barrelGeo = lathe([[0.19, 0.06], [0.184, 0.035], [0.18, -0.05], [0.186, -0.07], [0.2, -0.084]]);
const lipGeo = lathe([[0.188, 0.058], [0.19, 0.074], [0.195, 0.084], [0.203, 0.089], [0.21, 0.087], [0.213, 0.08], [0.21, 0.074]]);
const R0 = 0.066, R1 = 0.192;
function spokeGeo(tw) {
  const pts = [], S = 16, hw = t => 0.019 - 0.007 * t + 0.01 * Math.max(0, (t - 0.8) / 0.2) ** 2;
  for (let i = 0; i <= S; i++) { const t = i / S; pts.push([R0 + (R1 - R0) * t, -hw(t)]); }
  for (let i = S; i >= 0; i--) { const t = i / S; pts.push([R0 + (R1 - R0) * t, hw(t)]); }
  const g = new THREE.ExtrudeGeometry(poly(pts), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 3 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, y), t = clamp((r - R0) / (R1 - R0), 0, 1);
    const zf = 0.058 + 0.03 * Math.pow(t, 0.75) - 0.006 * Math.sin(Math.PI * t);
    const ang = Math.atan2(y, x) + tw * t;
    p.setXYZ(i, Math.cos(ang) * r, Math.sin(ang) * r, z - 0.025 + zf);
  }
  g.computeVertexNormals(); return g;
}
const spokesGeo = (() => { const parts = []; for (let k = 0; k < 5; k++) for (const s of [1, -1]) { const g = spokeGeo(s * 0.12 + 0.18); g.rotateZ(k * Math.PI * 2 / 5 + s * 0.17); parts.push(g); } return mergeGeos(parts); })();
const hubGeo = toZ(new THREE.CylinderGeometry(0.07, 0.074, 0.03, 48)).translate(0, 0, 0.045);
const hubFaceGeo = lathe([[0.0, 0.064], [0.03, 0.064], [0.06, 0.062], [0.072, 0.058], [0.074, 0.05]], 48);
const lugGeo = toZ(new THREE.CylinderGeometry(0.0105, 0.0105, 0.016, 6));
const lugSeatGeo = toZ(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 20));
const capGeo = lathe([[0.0, 0.072], [0.018, 0.071], [0.026, 0.068], [0.028, 0.062]], 40);
const capRingGeo = new THREE.TorusGeometry(0.029, 0.0025, 8, 40).translate(0, 0, 0.064);
const discGeo = toZ(new THREE.CylinderGeometry(0.14, 0.14, 0.022, 64));
const discHatGeo = toZ(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 40));
const caliperGeo = (() => { const s = new THREE.Shape(); s.absarc(0, 0, 0.158, 0.35, 1.05, false); s.absarc(0, 0, 0.105, 1.05, 0.35, true); const g = ext(s, 0.05, 0.006, 0.005); g.translate(0, 0, -0.025); return g; })();
for (const [n, x] of [['front', FA], ['rear', RA]]) for (const side of [1, -1]) {
  const w = new THREE.Group(); w.name = `wheel_${n}_${side > 0 ? 'R' : 'L'}`; w.position.set(x, WR, side * 0.735); if (side < 0) w.rotation.y = Math.PI; car.add(w);
  add('tire_carcass', carcassGeo, sidewallMat, 0, 0, 0, w);
  add('tire_tread', side > 0 ? treadA : treadB, treadMat, 0, 0, 0, w);
  add('rim_barrel', barrelGeo, alloyDark, 0, 0, 0, w);
  add('rim_lip', lipGeo, alloy, 0, 0, 0, w);
  add('rim_spokes', spokesGeo, alloy, 0, 0, 0, w);
  add('rim_hub', hubGeo, alloy, 0, 0, 0, w);
  add('rim_hub_face', hubFaceGeo, alloy, 0, 0, 0, w);
  for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5 + Math.PI / 5, cx = Math.cos(a) * 0.046, cy = Math.sin(a) * 0.046;
    add('lug_seat', lugSeatGeo, alloyDark, cx, cy, 0.0645, w); add('lug_nut', lugGeo, chrome, cx, cy, 0.07, w); }
  add('center_cap', capGeo, plastic, 0, 0, 0, w);
  add('center_cap_ring', capRingGeo, chrome, 0, 0, 0, w);
  add('brake_disc', discGeo, discMat, 0, 0, -0.005, w);
  add('brake_disc_hat', discHatGeo, discMat, 0, 0, 0.012, w);
  add('brake_caliper', caliperGeo, caliperMat, 0, 0, -0.005, w).rotation.z = side > 0 ? 1.9 : 0.55;
}
const linerGeo = new THREE.CylinderGeometry(AR - 0.012, AR - 0.012, 1.70, 48, 1, true, Math.PI / 2, Math.PI);
const linerMat = plastic.clone(); linerMat.name = 'arch_liner'; linerMat.side = THREE.DoubleSide;
for (const [n, x] of [['front', FA], ['rear', RA]]) add(`arch_liner_${n}`, linerGeo, linerMat, x, AY, 0).rotation.x = Math.PI / 2;

// ---------- Bumpers & trim ----------
function slab(n, x0, x1, hw, r, y0, y1, mat) {
  const s = new THREE.Shape();
  s.moveTo(x0, -hw + r); s.lineTo(x0, hw - r); s.quadraticCurveTo(x0, hw, x0 + r, hw); s.lineTo(x1 - r, hw); s.quadraticCurveTo(x1, hw, x1, hw - r);
  s.lineTo(x1, -hw + r); s.quadraticCurveTo(x1, -hw, x1 - r, -hw); s.lineTo(x0 + r, -hw); s.quadraticCurveTo(x0, -hw, x0, -hw + r);
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3, curveSegments: 16 });
  g.rotateX(Math.PI / 2); g.translate(0, y1, 0); return add(n, g, mat);
}
slab('rear_bumper', -2.215, -1.86, 0.855, 0.26, 0.30, 0.60, paint);
{ 
  add('rear_diffuser', rbox(0.05, 0.10, 0.95, 0.02), Std('diffuser_black', 0x0d0d0f, 0.6), -2.205, 0.40, 0);
  for (let i = -2; i <= 2; i++) add('diffuser_fin', B(0.05, 0.09, 0.012), plastic, -2.22, 0.40, i * 0.16);
  const reflector = Std('rear_reflector', 0x6d0a10, 0.3); // (passive: it shines back light, but doesn't light up with the tails)
  for (const s of [1, -1]) add('rear_reflector', rbox(0.012, 0.045, 0.16, 0.006), reflector, -2.205, 0.43, s * 0.74);
  add('bumper_shut_line', B(0.006, 0.004, 1.5), Std('panel_gap', 0x050505, 0.9), -2.172, 0.575, 0); }
slab('rocker_R', -0.95, 0.95, 0.06, 0.05, 0.25, 0.31, plastic).position.z = 0.84;
slab('rocker_L', -0.95, 0.95, 0.06, 0.05, 0.25, 0.31, plastic).position.z = -0.84;
// ---------- Underbody ----------
{
  const U = new THREE.Group(); U.name = 'underbody'; car.add(U);
  const uBlack = Std('underbody_coating', 0x161719, 0.82, 0.1);
  const uPlate = Std('skid_plate', 0x2a2c2f, 0.55, 0.5);
  const uSteel = Std('chassis_steel', 0x55595e, 0.5, 0.6);
  const uExh = Std('exhaust_steel', 0x8c8882, 0.42, 0.75);
  const uShield = Std('heat_shield', 0xbfc2c5, 0.3, 0.85);
  const u = (n, g, m, x, y, z) => add(n, g, m, x, y, z, U);
  const sU = (n, a, b, r, m) => { const s = strut(n, a, b, r, m); car.remove(s); U.add(s); return s; };
  const bolt = new THREE.CylinderGeometry(0.012, 0.012, 0.01, 12);
  u('floor_pan', B(3.95, 0.012, 1.26), uBlack, -0.05, 0.222, 0);
  // frame rails & crossmembers
  for (const z of [0.52, -0.52]) u('frame_rail', B(4.0, 0.055, 0.07), uSteel, -0.05, 0.19, z);
  for (const x of [1.95, 1.18, 0.62, -0.25, -0.95, -1.78]) u('crossmember', B(0.07, 0.05, 1.1), uSteel, x, 0.185, 0);
  // front engine skid plate (ribbed, bolted, chamfered nose)
  u('engine_skid_plate', B(0.55, 0.012, 0.98), uPlate, 1.76, 0.152, 0);
  const nose = u('skid_plate_nose', B(0.2, 0.012, 0.9), uPlate, 1.98, 0.175, 0); nose.rotation.z = 0.32;
  for (const z of [-0.3, -0.1, 0.1, 0.3]) u('skid_rib', B(0.45, 0.014, 0.025), uPlate, 1.76, 0.143, z);
  for (const x of [1.56, 1.96]) for (const z of [-0.44, 0, 0.44]) u('skid_bolt', bolt, uSteel, x, 0.142, z);
  for (const z of [-0.2, 0.2]) u('skid_vent', B(0.16, 0.004, 0.05), uBlack, 1.66, 0.144, z);
  u('transmission_plate', B(0.42, 0.012, 0.62), uPlate, 0.92, 0.158, 0);
  for (const z of [-0.2, 0, 0.2]) u('trans_rib', B(0.34, 0.012, 0.022), uPlate, 0.92, 0.15, z);
  for (const x of [0.75, 1.09]) for (const z of [-0.26, 0.26]) u('trans_bolt', bolt, uSteel, x, 0.15, z);
  // oil pan / gearbox glimpse between plates
  u('gearbox_case', new THREE.CylinderGeometry(0.11, 0.13, 0.34, 24).rotateZ(Math.PI / 2), uSteel, 1.25, 0.21, -0.08);
  // tunnel, driveshaft
  const tun = u('transmission_tunnel', new THREE.CylinderGeometry(0.13, 0.13, 1.85, 32, 1, true, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2), uBlack, -0.15, 0.223, 0);
  tun.material = uBlack.clone(); tun.material.name = 'tunnel'; tun.material.side = THREE.DoubleSide;
  u('driveshaft', new THREE.CylinderGeometry(0.03, 0.03, 1.7, 20).rotateZ(Math.PI / 2), uSteel, -0.25, 0.2, 0);
  for (const x of [0.6, -0.25, -1.1]) u('driveshaft_joint', new THREE.CylinderGeometry(0.045, 0.045, 0.05, 20).rotateZ(Math.PI / 2), uSteel, x, 0.2, 0);
  u('center_bearing', B(0.06, 0.04, 0.16), uBlack, -0.25, 0.21, 0);
  // heat shields
  for (const z of [0.15, -0.15]) u('heat_shield', B(1.6, 0.006, 0.18), uShield, -0.25, 0.214, z);
  // fuel tank (split around exhaust)
  for (const z of [0.38, -0.38]) {
    u('fuel_tank', B(0.72, 0.1, 0.34), uBlack, -0.62, 0.17, z);
    for (const x of [-0.42, -0.82]) u('tank_strap', B(0.035, 0.008, 0.36), uSteel, x, 0.118, z);
  }
  // dual exhaust with H-pipe, cats, resonators, mufflers
  for (const s of [1, -1]) {
    const path = new THREE.CatmullRomCurve3([V(1.55, 0.2, s * 0.22), V(1.3, 0.165, s * 0.16), V(0.9, 0.15, s * 0.13), V(0.3, 0.15, s * 0.13), V(-0.3, 0.15, s * 0.13), V(-0.95, 0.152, s * 0.13), V(-1.25, 0.165, s * 0.3), V(-1.55, 0.17, s * 0.4), V(-2.05, 0.2, s * 0.45), V(-2.22, 0.235, s * 0.45)]);
    u('exhaust_pipe', new THREE.TubeGeometry(path, 120, 0.026, 16), uExh, 0, 0, 0);
    u('catalytic_converter', new THREE.CapsuleGeometry(0.055, 0.28, 8, 24).rotateZ(Math.PI / 2), uExh, 0.62, 0.15, s * 0.13);
    u('resonator', new THREE.CapsuleGeometry(0.045, 0.3, 8, 24).rotateZ(Math.PI / 2), uExh, -0.55, 0.15, s * 0.13);
    const muf = u('muffler', new THREE.CapsuleGeometry(0.07, 0.36, 8, 24).rotateZ(Math.PI / 2), uExh, -1.78, 0.18, s * 0.43); muf.scale.set(1, 0.85, 1.35);
    u('muffler_shield', B(0.5, 0.006, 0.24), uShield, -1.78, 0.268, s * 0.43);
    for (const x of [0.1, -1.0, -1.55]) u('exhaust_hanger', B(0.015, 0.06, 0.015), uBlack, x, 0.19, s * 0.13 * (x < -1.2 ? 2.8 : 1));
    u('exhaust_tip', new THREE.CylinderGeometry(0.034, 0.034, 0.08, 24, 1, true).rotateZ(Math.PI / 2), chrome, -2.25, 0.235, s * 0.45).material = Object.assign(chrome.clone(), { side: THREE.DoubleSide, name: 'chrome_tip' });
  }
  u('h_pipe', new THREE.CylinderGeometry(0.022, 0.022, 0.26, 16).rotateX(Math.PI / 2), uExh, 0.15, 0.15, 0);
  // front suspension: lower A-arms, half-shafts, sway bar, tie rods
  for (const s of [1, -1]) {
    const hub = V(FA, 0.2, s * 0.6);
    sU('lower_arm_front', V(FA + 0.2, 0.185, s * 0.3), hub, 0.022, uSteel);
    sU('lower_arm_rear', V(FA - 0.18, 0.185, s * 0.3), hub, 0.022, uSteel);
    u('ball_joint', new THREE.SphereGeometry(0.035, 16, 12), uSteel, FA, 0.2, s * 0.6);
    sU('half_shaft', V(FA - 0.05, 0.215, s * 0.08), V(FA, 0.307, s * 0.62), 0.024, uSteel);
    u('cv_boot', new THREE.CylinderGeometry(0.04, 0.025, 0.08, 16).rotateX(Math.PI / 2), uBlack, FA - 0.01, 0.25, s * 0.5);
    sU('tie_rod', V(FA + 0.15, 0.215, s * 0.2), V(FA + 0.12, 0.23, s * 0.6), 0.012, uSteel);
    sU('sway_link', V(FA - 0.32, 0.18, s * 0.45), V(FA - 0.1, 0.2, s * 0.55), 0.01, uSteel);
  }
  u('front_sway_bar', new THREE.CylinderGeometry(0.014, 0.014, 0.9, 12).rotateX(Math.PI / 2), uSteel, FA - 0.32, 0.18, 0);
  u('steering_rack', new THREE.CylinderGeometry(0.03, 0.03, 0.42, 16).rotateX(Math.PI / 2), uSteel, FA + 0.15, 0.215, 0);
  // rear axle with differential and trailing arms
  u('rear_differential', new THREE.SphereGeometry(0.12, 32, 20), uSteel, RA, 0.2, 0).scale.set(1, 0.85, 1);
  u('diff_cover', new THREE.CylinderGeometry(0.09, 0.09, 0.02, 28).rotateZ(Math.PI / 2), uSteel, RA - 0.11, 0.2, 0);
  for (const s of [1, -1]) {
    sU('axle_tube', V(RA, 0.2, s * 0.1), V(RA, 0.2, s * 0.52), 0.04, uSteel);
    sU('axle_stub', V(RA, 0.2, s * 0.52), V(RA, 0.307, s * 0.64), 0.035, uSteel);
    sU('trailing_arm', V(RA + 0.62, 0.19, s * 0.52), V(RA, 0.2, s * 0.5), 0.022, uSteel);
    u('spring_perch', new THREE.CylinderGeometry(0.07, 0.07, 0.015, 24), uBlack, RA, 0.24, s * 0.45);
  }
  sU('panhard_rod', V(RA + 0.12, 0.21, -0.52), V(RA + 0.12, 0.21, 0.4), 0.016, uSteel);
  for (const s of [1, -1]) u('jack_point', B(0.12, 0.02, 0.04), uSteel, 0.95 * s - 0.05, 0.215, 0.7);
}
add('license_plate_rear', B(0.012, 0.11, 0.52), white, -2.19, 0.72, 0);
add('trunk_seam', B(0.006, 0.004, 1.5), plastic, -1.70, 1.07, 0);

// ---------- Lamps & light sources ----------
const lights = { low: [], high: [], fog: [] };
function spot(n, pos, tgt, angle, pen) { const l = new THREE.SpotLight(0xfff2dc, 0, 0, angle, pen, 2); l.name = n; l.position.copy(pos); l.target.position.copy(tgt); l.target.name = n + '_target'; car.add(l, l.target); return l; }
const bulbGeo = new THREE.SphereGeometry(0.03, 20, 14);
for (const s of [1, -1]) {
  const sfx = s > 0 ? 'R' : 'L', turn = s > 0 ? turnR : turnL;
  add(`side_repeater_${sfx}`, rbox(0.05, 0.022, 0.012, 0.005), turn, 1.62, 0.77, s * sideZ(1.62, 0.77, 0.872));
  // tail cluster
  const t = new THREE.Group(); t.name = `taillamp_${sfx}`; t.position.set(-2.16, 0.82, s * 0.64); t.rotation.y = s * 0.2; car.add(t);
  add('tail_housing', rbox(0.07, 0.175, 0.34, 0.03), plastic, 0.025, 0.005, 0, t);
  add('tail_brake', rbox(0.07, 0.095, 0.315, 0.025), tailMat, -0.012, 0.038, 0, t);
  add('rear_turn', rbox(0.07, 0.052, 0.20, 0.018), turn, -0.012, -0.042, s * 0.055, t);
  add('reverse', rbox(0.071, 0.052, 0.10, 0.018), revMat, -0.012, -0.042, -s * 0.105, t);
  add('tail_lens', rbox(0.02, 0.18, 0.345, 0.03), lensClear, -0.052, 0.005, 0, t);
  add('tail_wrap', rbox(0.18, 0.09, 0.03, 0.02), tailMat, 0.05, 0.035, s * 0.165, t);
  // mirrors
  const mg = new THREE.Group(); mg.name = `mirror_${sfx}`; mg.position.set(0.56, 1.08, s * 0.80); car.add(mg);
  add('mirror_arm', rbox(0.09, 0.035, 0.11, 0.015), plastic, 0.0, -0.015, s * 0.045, mg).rotation.y = -s * 0.25;
  const hs = add('mirror_housing', new THREE.SphereGeometry(0.1, 40, 24), paint, -0.01, 0.03, s * 0.15, mg); hs.scale.set(0.52, 0.62, 1.0);
  add('mirror_cap_black', new THREE.SphereGeometry(0.1, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.35), plastic, -0.01, 0.075, s * 0.15, mg).scale.set(0.52, 0.3, 1.0);
  add('mirror_glass', rbox(0.006, 0.095, 0.17, 0.003), chrome, -0.062, 0.03, s * 0.15, mg);
  add('mirror_turn', rbox(0.02, 0.012, 0.06, 0.005), turn, 0.0, 0.0, s * 0.235, mg);
  add(`side_molding_${sfx}`, rbox(1.5, 0.035, 0.02, 0.009), plastic, -0.12, 0.60, s * sideZ(-0.12, 0.60, 0.873));
  const tilt = y => s * Math.atan((sideIn(0, y + 0.01) - sideIn(0, y - 0.01)) / 0.02);
  for (const x of [-0.30, -1.10]) {
    add(`door_handle_recess_${sfx}`, rbox(0.15, 0.045, 0.006, 0.003), plastic, x, 0.86, s * sideZ(x, 0.86, 0.871)).rotation.x = tilt(0.86);
    add(`door_handle_${sfx}`, rbox(0.14, 0.026, 0.022, 0.011), paint, x, 0.862, s * sideZ(x, 0.862, 0.878)).rotation.x = tilt(0.86);
    if (x > -0.5) add(`door_lock_${sfx}`, new THREE.CylinderGeometry(0.009, 0.009, 0.006, 16).rotateX(Math.PI / 2), chrome, x + 0.1, 0.862, s * sideZ(x + 0.1, 0.862, 0.875));
  }
  const gapMat = Std('panel_gap', 0x050505, 0.9);
  const seam = (n, pts) => add(n, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, s * sideZ(x, y)))), 48, 0.0025, 5), gapMat);
  const vline = (x, y0, y1) => Array.from({ length: 9 }, (_, i) => [x, y0 + (y1 - y0) * i / 8]);
  seam('door_seam', vline(-0.45, 0.37, 0.99)); seam('door_seam', vline(0.69, 0.40, 0.965)); seam('door_seam', vline(-1.255, 0.76, 0.99));
  seam('door_seam_bottom', Array.from({ length: 13 }, (_, i) => [0.69 - 1.94 * i / 12, 0.37]));
  if (s > 0) { const cx = -1.62, cy = 0.79, R = 0.062, ringPts = Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R]; });
    add('fuel_flap_gap', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ringPts.map(([x, y]) => V(x, y, sideZ(x, y, 0.8745))), true), 80, 0.0032, 6, true), gapMat);
    const lid = new THREE.CircleGeometry(R - 0.004, 40), lp = lid.attributes.position; for (let i = 0; i < lp.count; i++) { const x = cx + lp.getX(i), y = cy + lp.getY(i); lp.setXYZ(i, x, y, sideZ(x, y, 0.8755)); } lid.computeVertexNormals(); add('fuel_flap', lid, paint); }
  add(`wiper_${sfx}`, B(0.02, 0.012, 0.55), plastic, 0.775, 1.035, s * 0.12 - 0.08).rotation.y = 0.2;
  lights.low.push(spot(`low_beam_${sfx}`, V(faceX(0.70, 0.57) + 0.05, 0.70, s * 0.57), V(9, 0, s * 0.9), 0.5, 0.75));
  lights.high.push(spot(`high_beam_${sfx}`, V(faceX(0.72, 0.72) + 0.05, 0.72, s * 0.72), V(20, 0.4, s * 0.5), 0.3, 0.6));
  lights.fog.push(spot(`fog_beam_${sfx}`, V(faceX(0.36, 0.62) + 0.05, 0.36, s * 0.62), V(6, 0, s * 1.6), 0.85, 0.9));
}
// ---------- Front fascia ----------
let drlMat; // created in the fascia block, returned for the pages' daytime-running-light toggles
{
  const F = new THREE.Group(); F.name = 'front_fascia'; car.add(F);
  const glossBlack = Std('gloss_black', 0x0d0d0f, 0.22, 0.1);
  const slotGrey = Std('grille_slot_surround', 0x2a2b2e, 0.45, 0.2);
  const deepBlack = Std('grille_back', 0x040405, 0.95);
  const bumperBlack = Std('bumper_black_textured', 0x1b1c1e, 0.88);
  const lampHousing = Std('lamp_housing', 0x3a3d42, 0.35, 0.6);
  drlMat = Lamp('drl_light_guide', 0xdfe6ee, 0xffffff);
  const hexTex = (() => { const r = 16, h = r * Math.sqrt(3), c = document.createElement('canvas'); c.width = r * 3 * 5; c.height = Math.round(h * 8); const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = '#5a5c60'; x.lineWidth = 6;
    for (let j = -1; j < 10; j++) for (let i = -1; i < 17; i++) { const cx = i * r * 1.5, cy = j * h + (i % 2 ? h / 2 : 0); x.beginPath(); for (let k = 0; k <= 6; k++) { const a = k * Math.PI / 3; x.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); } x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const honey = (rx, ry) => { const t = hexTex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return Std('honeycomb_mesh', 0xffffff, 0.7, 0.1, { map: t, bumpMap: t, bumpScale: 3 }); };
  // rounded polygon, resampled evenly so it can bend onto the nose surface
  function ring(pts, r, N) { const s = new THREE.Shape(), n = pts.length;
    for (let i = 0; i < n; i++) { const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const p1 = [p[0] + (a[0] - p[0]) * Math.min(r, da / 2) / da, p[1] + (a[1] - p[1]) * Math.min(r, da / 2) / da];
      const p2 = [p[0] + (b[0] - p[0]) * Math.min(r, db / 2) / db, p[1] + (b[1] - p[1]) * Math.min(r, db / 2) / db];
      i ? s.lineTo(...p1) : s.moveTo(...p1); s.quadraticCurveTo(p[0], p[1], ...p2); }
    s.closePath(); const sp = s.getSpacedPoints(N || 140); sp.pop(); return sp; }
  const shape = (pts, r, holes = [], N) => { const s = new THREE.Shape(ring(pts, r, N)); holes.forEach(([hp, hr]) => s.holes.push(new THREE.Path(ring(hp, hr, 60)))); return s; };
  function flip(g) { if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
    else for (const k in g.attributes) { const at = g.attributes[k], s = at.itemSize, a = at.array; for (let i = 0; i < at.count; i += 3) for (let c = 0; c < s; c++) { const t = a[(i + 1) * s + c]; a[(i + 1) * s + c] = a[(i + 2) * s + c]; a[(i + 2) * s + c] = t; } } }
  // local (u = lateral, v = height, w = offset out of surface) -> car space on the nose
  // split long triangle edges so the piece can follow the curved nose instead of cutting chords through it
  function tess(g, L = 0.015) {
    { const p = g.attributes.position; let lo = 9; for (let i = 0; i < p.count; i++) lo = Math.min(lo, p.getY(i)); if (lo > 0.47) return g; }
    const n = g.index ? g.toNonIndexed() : g, P = n.attributes.position.array, U = n.attributes.uv && n.attributes.uv.array;
    const op = [], ou = [];
    const push = (a, b, c) => {
      const d = (p, q) => Math.max(p[1], q[1]) < 0.47 || Math.min(p[1], q[1]) < 0.47 ? Math.abs(p[1] - q[1]) : 0;
      const ab = d(a, b), bc = d(b, c), ca = d(c, a), m = Math.max(ab, bc, ca);
      if (m <= L || op.length > 300000) { for (const v of [a, b, c]) { op.push(v[0], v[1], v[2]); if (U) ou.push(v[3], v[4]); } return; }
      const mid = (p, q) => p.map((x, i) => (x + q[i]) / 2);
      if (m === ab) { const k = mid(a, b); push(a, k, c); push(k, b, c); }
      else if (m === bc) { const k = mid(b, c); push(a, b, k); push(a, k, c); }
      else { const k = mid(c, a); push(a, b, k); push(k, b, c); }
    };
    const vtx = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0];
    for (let i = 0; i < P.length / 3; i += 3) push(vtx(i), vtx(i + 1), vtx(i + 2));
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(op, 3));
    if (U) out.setAttribute('uv', new THREE.Float32BufferAttribute(ou, 2)); return out;
  }
  function conform(g0, side) { const g = tess(g0); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i), w = p.getZ(i), z = side * u; p.setXYZ(i, faceX(v, z) + w, v, z); }
    if (side > 0) flip(g); g.computeVertexNormals(); return g; }
  const panel = (shp, w0, w1, side = 1) => { const g = new THREE.ExtrudeGeometry(shp, { depth: w1 - w0, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, w0); return conform(g, side); };
  const flat = (shp, w, side = 1) => { const g = new THREE.ShapeGeometry(shp, 1); g.translate(0, 0, w); return conform(g, side); };
  const fa = (n, g, m) => add(n, g, m, 0, 0, 0, F);
  const mir = (pts, k = 1) => pts.map(([u, v]) => [u * k, v]);

  // Grille: gloss-black trapezoid frame, two rows of slots, chrome bar, honeycomb band
  const half = v => 0.36 + (v - 0.595) / 0.18 * 0.08;
  const slotsTop = [[0.08, 0.215], [0.232, 0.385]], slotsBot = [[0.08, 0.205], [0.222, 0.355]];
  const rect = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  const holes = [];
  for (const k of [1, -1]) {
    for (const [u0, u1] of slotsTop) holes.push([mir(rect(u0, u1, 0.722, 0.756), k).reverse(), 0.008]);
    for (const [u0, u1] of slotsBot) holes.push([mir(rect(u0, u1, 0.652, 0.688), k).reverse(), 0.008]);
  }
  holes.push([[[-0.35, 0.645], [0.35, 0.645], [0.338, 0.613], [-0.338, 0.613]].reverse(), 0.008]);
  fa('grille_back', flat(shape([[-0.43, 0.77], [0.43, 0.77], [0.355, 0.60], [-0.355, 0.60]], 0.02), 0.002), deepBlack);
  fa('grille_frame', panel(shape([[-0.445, 0.778], [0.445, 0.778], [0.36, 0.592], [-0.36, 0.592]], 0.03, holes, 220), 0.002, 0.018), glossBlack);
  fa('grille_honeycomb', flat(shape([[-0.355, 0.648], [0.355, 0.648], [0.34, 0.61], [-0.34, 0.61]], 0.006), 0.006), honey(6, 3.5));
  for (const k of [1, -1]) {
    for (const [u0, u1, v0, v1] of [...slotsTop.map(([a, b]) => [a, b, 0.722, 0.756]), ...slotsBot.map(([a, b]) => [a, b, 0.652, 0.688])]) {
      const o = mir(rect(u0 - 0.008, u1 + 0.008, v0 - 0.008, v1 + 0.008), k), i = mir(rect(u0, u1, v0, v1), k).reverse();
      fa('grille_slot_surround', panel(shape(k > 0 ? o : o.reverse(), 0.012, [[k > 0 ? i : i.reverse(), 0.008]], 120), 0.016, 0.024), slotGrey);
      const vane = mir(rect(u0 + 0.004, u1 - 0.004, (v0 + v1) / 2 - 0.004, (v0 + v1) / 2 + 0.004), k);
      fa('grille_slot_vane', panel(shape(k > 0 ? vane : vane.reverse(), 0.003), 0.006, 0.012), slotGrey);
    }
    const bar = mir(rect(0.075, half(0.705) - 0.02, 0.699, 0.712), k);
    fa('grille_chrome_bar', panel(shape(k > 0 ? bar : bar.reverse(), 0.005), 0.018, 0.026), chrome);
  }
  { const e = new THREE.Shape(); e.absellipse(0, 0.705, 0.052, 0.034, 0, Math.PI * 2, false, 0); const sp = e.getSpacedPoints(80); sp.pop();
    const es = new THREE.Shape(sp), hole = new THREE.Shape(); hole.absellipse(0, 0.705, 0.04, 0.024, 0, Math.PI * 2, true, 0); const hp = hole.getSpacedPoints(60); hp.pop(); es.holes.push(new THREE.Path(hp));
    fa('emblem_ring', panel(es, 0.018, 0.03), chrome);
    const ei = new THREE.Shape(); ei.absellipse(0, 0.705, 0.041, 0.025, 0, Math.PI * 2, false, 0); const ip = ei.getSpacedPoints(60); ip.pop();
    fa('emblem_center', panel(new THREE.Shape(ip), 0.018, 0.026), glossBlack); }

  // Headlamps: swept shape, chrome reflectors, twin bowls, light-guide DRL, clear lens
  const H = [[0.462, 0.633], [0.462, 0.776], [0.62, 0.792], [0.78, 0.792], [0.835, 0.776], [0.856, 0.73], [0.832, 0.674], [0.62, 0.643]];
  const Hin = [[0.474, 0.645], [0.474, 0.766], [0.62, 0.781], [0.776, 0.781], [0.826, 0.768], [0.843, 0.73], [0.822, 0.684], [0.62, 0.654]];
  const bowl = new THREE.LatheGeometry([[0.0, -0.002], [0.016, 0.0], [0.03, 0.006], [0.04, 0.016], [0.044, 0.026]].map(p => new THREE.Vector2(...p)), 40).rotateX(Math.PI / 2);
  const bowlIn = bowl.clone(); flip(bowlIn);
  const bulb = new THREE.SphereGeometry(0.016, 20, 14);
  for (const s of [1, -1]) {
    const sfx = s > 0 ? 'R' : 'L', turn = s > 0 ? turnR : turnL, P = pts => s > 0 ? pts : pts.slice().reverse();
    fa(`headlamp_housing_${sfx}`, panel(shape(P(H), 0.03, [], 160), -0.004, 0.006, s), lampHousing);
    fa(`headlamp_reflector_${sfx}`, flat(shape(P(Hin), 0.025, [], 160), 0.0065, s), chrome);
    for (const [n, u, v, r] of [['headlamp_low', 0.565, 0.712, 1], ['headlamp_high', 0.725, 0.728, 0.82]]) {
      const x = faceX(v, s * u) + 0.007;
      const b = add(`${n}_bowl_${sfx}`, bowl, chrome, x, v, s * u, F); b.scale.setScalar(r); b.rotation.y = Math.PI / 2;
      add(`${n}_bowl_inner_${sfx}`, bowlIn, chrome, x, v, s * u, F).scale.copy(b.scale); F.children[F.children.length - 1].rotation.y = Math.PI / 2;
      add(`${n}_${sfx}`, bulb, headMat, x + 0.01, v, s * u, F).scale.setScalar(r);
    }
    fa(`front_turn_${sfx}`, flat(shape(P([[0.775, 0.684], [0.822, 0.69], [0.838, 0.728], [0.81, 0.728]]), 0.008), 0.008, s), turn);
    const guide = new THREE.CatmullRomCurve3([[0.805, 0.688], [0.834, 0.735], [0.80, 0.77], [0.65, 0.774], [0.505, 0.762], [0.488, 0.715], [0.505, 0.666], [0.56, 0.658]].map(([u, v]) => V(u, v, 0.014)));
    fa(`drl_${sfx}`, conform(new THREE.TubeGeometry(guide, 120, 0.0055, 10), -s * -1 > 0 ? 1 : -1), drlMat);
    fa(`headlamp_lens_${sfx}`, panel(shape(P(H), 0.03, [], 160), 0.006, 0.026, s), lensClear);
  }

  // Bumper: centred plate, wide textured lower intake with honeycomb and chrome-bezel fog lamps
  { const x = faceX(0.48, 0);
    fa('plate_recess', panel(shape([[-0.285, 0.418], [0.285, 0.418], [0.285, 0.54], [-0.285, 0.54]], 0.015), -0.004, 0.004), bumperBlack);
    add('license_plate_front', B(0.008, 0.108, 0.52), white, x + 0.008, 0.479, 0, F);
    add('license_plate_band', B(0.009, 0.098, 0.04), Std('plate_band_blue', 0x1a3a8c, 0.5), x + 0.009, 0.479, -0.235, F); }
  const fogPod = k => mir([[0.545, 0.398], [0.705, 0.398], [0.735, 0.315], [0.535, 0.315]], k);
  const intakeHole = [[-0.47, 0.405], [0.47, 0.405], [0.505, 0.31], [-0.505, 0.31]];
  fa('lower_intake_surround', panel(shape([[-0.735, 0.428], [0.735, 0.428], [0.792, 0.37], [0.765, 0.292], [-0.765, 0.292], [-0.792, 0.37]], 0.035, [[intakeHole.slice().reverse(), 0.025]], 240), -0.002, 0.012), bumperBlack);
  fa('lower_intake_honeycomb', flat(shape(intakeHole, 0.025), 0.002), honey(8, 4.5));
  for (const [z0, z1] of [[-0.47, -0.16], [0.16, 0.47]]) fa('lower_intake_bar', panel(shape([[z0, 0.354], [z1, 0.354], [z1, 0.362], [z0, 0.362]], 0.003), 0.002, 0.009), bumperBlack);
  for (const s of [1, -1]) {
    const sfx = s > 0 ? 'R' : 'L', P = pts => s > 0 ? pts : pts.slice().reverse();
    const inner = [[0.562, 0.386], [0.692, 0.386], [0.716, 0.327], [0.553, 0.327]];
    fa(`fog_bezel_${sfx}`, panel(shape(P(fogPod(1)), 0.022, [[P(inner).slice().reverse(), 0.016]], 140), 0.008, 0.022, s), chrome);
    fa(`fog_reflector_${sfx}`, flat(shape(P(inner), 0.016), 0.010, s), chrome);
    const x = faceX(0.356, s * 0.632) + 0.012;
    add(`fog_bowl_${sfx}`, bowl, chrome, x, 0.356, s * 0.632, F).rotation.y = Math.PI / 2; F.children[F.children.length - 1].scale.setScalar(0.62);
    add(`foglamp_${sfx}`, bulb, fogMat, x + 0.006, 0.356, s * 0.632, F).scale.setScalar(0.8);
    fa(`fog_lens_${sfx}`, panel(shape(P(inner), 0.016), 0.012, 0.02, s), lensClear);
  }
  // hood shut line + tow-eye cover
  fa('hood_shut_line', conform(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-0.83, -0.5, 0, 0.5, 0.83].map(u => V(u, 0.80 - Math.abs(u) ** 2 * 0.02, 0.0))), 80, 0.0022, 6), 1), deepBlack);
  fa('tow_eye_cover', panel(shape([[-0.66, 0.44], [-0.62, 0.44], [-0.62, 0.47], [-0.66, 0.47]], 0.006), 0.0, 0.002), paint);
  F.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = o.material !== lensClear; });
}
const ant = add('antenna', new THREE.CylinderGeometry(0.003, 0.005, 0.7, 8), plastic, -0.15, 1.78, 0.25); ant.rotation.z = 0.7;
add('antenna_base', B(0.06, 0.02, 0.03), plastic, 0.07, 1.51, 0.25);
const P = (n, c, x, y, z, d) => { const l = new THREE.PointLight(c, 0, d, 2); l.name = n; l.position.set(x, y, z); car.add(l); return l; };
const rearGlow = P('rear_red_glow', 0xff2020, -2.8, 0.7, 0, 6);
const revGlow = P('reverse_glow', 0xffffff, -2.9, 0.6, 0, 8);
const domeGlow = P('dome_light', 0xffe8c8, -0.35, 1.35, 0, 3);
const turnGlowL = P('turn_glow_L', 0xff8a00, 0, 0.7, -1.2, 4), turnGlowR = P('turn_glow_R', 0xff8a00, 0, 0.7, 1.2, 4);

return { car, paint, headMat, tailMat, cbrakeMat, revMat, fogMat, lights, extraLights: [rearGlow, revGlow, domeGlow, turnGlowL, turnGlowR, cabinFill], IN, glass, lensClear, domeMat, gaugeFace, radioDisp, turnL, turnR, drlMat };
}
