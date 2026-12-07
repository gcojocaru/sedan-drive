// The trams, trains and buses as shapes (rail-cars.js draws them instanced). Each body is lofted along its length from
// its cross-section (rounded roof shoulders, the sides leaning in a little); a cab end narrows in plan and its windscreen
// slopes back. On the sides: a black window band with panes looking into a lit saloon, doors with glazed leaves, and a
// dark skirt; on top, roof gear (and a tram's pantograph); underneath, a train's bogies or a bus's wheels in their arches.
// Lamps and a lit destination sign sit on each cab. Local +x is forward, y up, the right side +z.
// transitModel(kind, k, cab) → { body, trim, glass, head, tail, sign } geometries (null when a part has none): body takes
// the line's livery (white, tinted per instance), trim its own vertex colours, glass the saloon (interiorTexture), sign
// the destination display (signTexture). k: the kind's sizes (rail-traffic.js KINDS, buses.js BUS); cab: whether this car
// is the one with the driver's end at +x (a rail car without one has gangway bellows at both ends instead).
import * as THREE from 'three';
import { makeTex } from './world-kit.js';
import { box, collect, strip } from './traffic-models.js';

const clamp01 = x => Math.max(0, Math.min(1, x));
// Per kind: r the roof shoulder's radius, lean how far the sides lean in by the shoulder, belt and top the window band,
// nose the cab's length, narrow its width at the tip, slope how far its windscreen leans back; roof: the roof's colour
// (null: the livery), upper: the body's colour above the livery, which runs up to just under the windows; doors [x, width] on both sides (a bus: the right side only); low: a bus's body above its wheels.
const SHAPE = {
  tram: { r: 0.32, lean: 0.06, belt: 1.02, top: 2.5, nose: 1.5, narrow: 0.62, slope: 0.7, roof: '#d6d9da', upper: '#eef0ef', doors: [[-2.5, 1.3], [2.3, 1.3]], pantograph: true },
  train: { r: 0.5, lean: 0.09, belt: 1.85, top: 2.9, nose: 2.3, narrow: 0.56, slope: 1.05, roof: '#a9aeb1', upper: '#e4e7e8', doors: [[-6.6, 1.4], [6.4, 1.4]], bogies: true },
  bus: { r: 0.22, lean: 0.03, belt: 1.22, top: 2.62, nose: 0.3, narrow: 1, slope: 0.2, rear: 0.12, roof: null, doors: [[5.0, 1.2], [-0.2, 1.25]], right: true, low: 1.15 }
};
const DARK = '#1c2023', SEAL = '#2a2e31', RUBBER = '#2b2c2e';

// the right half of the cross-section, [y, z] from the bottom's middle up the side and over the roof to its middle
function profile(F, H, w, r, lean, line) {
  const p = [[F, 0], [F, w - 0.05], [F + 0.05, w], ...(line ? [[line, w - lean * (line - F - 0.05) / (H - r - F - 0.05)]] : []), [H - r, w - lean]];
  for (let i = 1; i <= 5; i++) { const a = i / 5 * Math.PI / 2; p.push([H - r + r * Math.sin(a), w - lean - r + r * Math.cos(a)]); }
  p.push([H, 0]); return p;
}
// turn a geometry's faces to look along out(centroid) (a Vector3), recomputing its normals
function orient(g, out) {
  const p = g.attributes.position, ix = g.index.array, v = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(p, ix[j]));
  const n = new THREE.Vector3().crossVectors(v[1].clone().sub(v[0]), v[2].clone().sub(v[0])), c = v[0].clone().add(v[1]).add(v[2]).divideScalar(3);
  if (n.dot(out(c)) < 0) { const a = Array.from(ix); for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]]; g.setIndex(a); }
  g.computeVertexNormals(); return g;
}
// a four-cornered panel (corners a b along the bottom, c d along the top), facing `out`, with uv 0–1 across it
function panel(a, b, c, d, out) {
  const g = strip([[a, c], [b, d]]); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 1], 2));
  return orient(g, () => out);
}
// polygon faces (a closed ring of 3D points, flat enough seen along `axis`), facing `out`
function cap(ring, out, axis) {
  const flat = ring.map(p => axis === 0 ? new THREE.Vector2(p[2], p[1]) : new THREE.Vector2(p[0], p[1]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ring.flat(), 3));
  g.setIndex(THREE.ShapeUtils.triangulateShape(flat, []).flat()); return orient(g, () => out);
}

export function transitModel(kind, k, cab) {
  const s = SHAPE[kind], L = k.len, W = k.width, w = W / 2, H = k.height, F = s.low ?? k.floor ?? (kind === 'tram' ? 0.3 : 1.1);
  const body = collect(), trim = collect(), glass = collect(true), head = collect(), tail = collect(), sign = collect(true);
  const front = cab ? { len: s.nose, narrow: s.narrow, slope: s.slope } : null, rear = kind === 'bus' ? { len: s.nose, narrow: 1, slope: s.rear } : null;
  const top = H - s.r, u = y => clamp01((y - s.belt) / (top - s.belt)); // (how far up the windscreen: it leans back above the belt)
  const line = s.upper ? s.belt - 0.12 : 0, prof = profile(F, H, w, s.r, s.lean, line);
  const ring = [...prof, ...prof.slice(1, -1).reverse().map(([y, z]) => [y, -z])]; // the whole cross-section, a closed loop
  const halfAt = y => y <= F + 0.05 ? w : y >= top ? w - s.lean : w - s.lean * (y - F - 0.05) / (top - F - 0.05); // the side's half-width at y
  // the rings along the body: the straight run, and five more into each shaped end
  const at = (x, end, t, sg) => ring.map(([y, z]) => [x - sg * (end ? end.slope * t * u(y) : 0), y, z * (end ? 1 - (1 - end.narrow) * t * t : 1)]);
  const xs0 = -L / 2 + (rear?.len ?? 0), xs1 = L / 2 - (front?.len ?? 0), rings = [];
  if (rear) for (let i = 5; i > 0; i--) rings.push(at(xs0 - rear.len * i / 5, rear, i / 5, -1));
  rings.push(at(xs0, null, 0, 1), at(xs1, null, 0, 1));
  if (front) for (let i = 1; i <= 5; i++) rings.push(at(xs1 + front.len * i / 5, front, i / 5, 1));
  const mid = (F + H) / 2, out = c => new THREE.Vector3(0, c.y - mid, c.z);
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length, lo = Math.min(ring[i][0], ring[j][0]), roof = lo >= top - 1e-6;
    const g = orient(strip(rings.map(r => [r[i], r[j]])), out); if (roof && s.roof) trim.add(g, s.roof); else if (line && lo >= line - 1e-6) trim.add(g, s.upper); else body.add(g);
  }
  body.add(cap(rings[0], new THREE.Vector3(-1, 0, 0), 0)); body.add(cap(rings.at(-1), new THREE.Vector3(1, 0, 0), 0));
  const noseX = (y, e, sg) => sg * L / 2 - sg * (e ? e.slope * u(y) : 0); // where an end stands at height y
  const side = (x0, x1, y0, y1, sg, off, to = trim, hex = DARK) => // a panel on the side sg (+1 right), off m proud of it
    to.add(panel([x0, y0, sg * (halfAt(y0) + off)], [x1, y0, sg * (halfAt(y0) + off)], [x0, y1, sg * (halfAt(y1) + off)], [x1, y1, sg * (halfAt(y1) + off)], new THREE.Vector3(0, 0, sg)), hex);
  const face = (e, sg, y0, y1, half, off, to = trim, hex = DARK) => { // a panel on an end (sg +1 the front), half wide at each height
    const zf = e?.narrow ?? 1, p = (y, z) => [noseX(y, e, sg) + sg * off, y, z * (half(y) * zf)];
    const ys = [y0, ...(y0 < s.belt && s.belt < y1 ? [s.belt] : []), y1]; // (bent where the end starts to lean back)
    for (let i = 0; i + 1 < ys.length; i++) {
      const g = panel(p(ys[i], -sg), p(ys[i], sg), p(ys[i + 1], -sg), p(ys[i + 1], sg), new THREE.Vector3(sg, 0, 0)), v = ys.map(y => (y - y0) / (y1 - y0));
      if (to === glass) g.setAttribute('uv', new THREE.Float32BufferAttribute([0, v[i], 0, v[i + 1], 1, v[i], 1, v[i + 1]], 2));
      to.add(g, hex);
    }
  };
  // the window band, the doors and the panes between them
  const sides = s.right ? [1] : [1, -1], bx0 = xs0 + (rear ? 0.1 : 0.35), bx1 = xs1 - (front ? 0.05 : 0.35);
  for (const sg of [1, -1]) {
    side(bx0, bx1, s.belt - 0.05, s.top + 0.07, sg, 0.008);
    if (kind !== 'bus') side(-L / 2 + 0.05, L / 2 - 0.05 - (front ? s.nose * 0.6 : 0), F, F + 0.16, sg, 0.006, trim, '#34373a'); // (the skirt)
  }
  const doors = s.doors.filter(([x, d]) => x + d / 2 < bx1 - 0.1 && x - d / 2 > bx0 + 0.1);
  for (const sg of sides) for (const [x, d] of doors) {
    side(x - d / 2 - 0.05, x + d / 2 + 0.05, (s.low ? 0.32 : F) + 0.04, s.top + 0.1, sg, 0.012, trim, SEAL);
    for (const [a, b] of [[x - d / 2 + 0.07, x - 0.025], [x + 0.025, x + d / 2 - 0.07]]) side(a, b, (s.low ? 0.32 : F) + 0.5, s.top, sg, 0.02, glass);
  }
  for (const sg of [1, -1]) {
    const gaps = [bx0 + 0.1, ...(sides.includes(sg) ? doors : []).sort((a, b) => a[0] - b[0]).flatMap(([x, d]) => [x - d / 2 - 0.12, x + d / 2 + 0.12]), bx1 - 0.1];
    for (let i = 0; i < gaps.length; i += 2) {
      const len = gaps[i + 1] - gaps[i], m = Math.max(1, Math.round(len / 1.55)), pane = (len - (m - 1) * 0.1) / m; if (pane < 0.45) continue;
      for (let p = 0; p < m; p++) { const a = gaps[i] + p * (pane + 0.1); side(a, a + pane, s.belt + 0.02, s.top, sg, 0.014, glass); }
    }
  }
  // the driver's end: windscreen in its dark surround, the destination sign over it, lamps under it
  const ends = [...(front ? [[front, 1]] : []), ...(rear ? [[rear, -1]] : [])];
  for (const [e, sg] of ends) {
    const bus = kind === 'bus', lo = sg > 0 ? (bus ? 1.02 : s.belt - 0.1) : s.top - 0.55, hi = s.top + (sg > 0 ? 0.08 : 0);
    face(e, sg, lo - 0.06, hi + 0.06, y => halfAt(y) - 0.05, 0.006);
    face(e, sg, lo, hi, y => halfAt(y) - 0.13, 0.012, glass);
    if (sg > 0) face(e, sg, hi + 0.1, Math.min(H - 0.08, hi + 0.36), () => bus ? w - 0.35 : 0.5, 0.06, sign, '#ffffff');
    // the lamps, each cluster in a dark bezel: on a rail cab a headlamp with a red marker lamp inboard (lit at the rear
    // end), on a bus headlamps on the black panel under the windscreen and tall tail lamps either side of the engine
    const ly = bus ? 0.72 : Math.max(F + 0.35, s.belt - 0.4), lz = (bus ? w : halfAt(ly) * e.narrow) - (bus ? 0.32 : 0.34), x = noseX(ly, e, sg) + sg * 0.006;
    if (bus && sg > 0) face(e, sg, 0.56, lo - 0.06, () => w - 0.06, 0.004, trim, '#16181a');
    for (const z of [-1, 1]) {
      if (!bus) trim.add(box(x - sg * 0.004, ly, z * (lz - 0.12), 0.03, 0.24, 0.56), '#141618');
      (sg > 0 ? head : tail).add(box(x, ly, z * lz, 0.03, bus && sg < 0 ? 0.55 : bus ? 0.17 : 0.15, bus ? 0.4 : 0.28), '#ffffff');
      if (!bus) tail.add(box(x, ly, z * (lz - 0.3), 0.03, 0.12, 0.14), '#ffffff');
      if (bus && sg > 0) trim.add(box(x, ly, z * (lz - 0.3), 0.03, 0.12, 0.12), '#d98a1c'); // (the indicators beside them)
      if (!bus) trim.add(box(x + sg * 0.01, ly - 0.25, z * (lz - 0.1), 0.02, 0.08, 0.14), '#d98a1c');
    }
  }
  // gangway bellows at a rail car's coupled ends
  if (kind !== 'bus') for (const sg of cab ? [-1] : [-1, 1]) trim.add(box(sg * (L / 2 + k.gap / 4), (F + H) / 2 - 0.1, 0, k.gap / 2 + 0.06, H - F - 0.5, W - 0.6), RUBBER);
  if (kind === 'tram') {
    trim.add(box(cab ? -1.2 : 1.8, H + 0.14, 0, cab ? 2.6 : 2.2, 0.28, 1.5), '#b8bcbe'); // (the roof's equipment housing)
    if (!cab) { // the pantograph: a frame on insulators, the lower and upper arms folded into a knee, the collector across
      trim.add(box(-1.2, H + 0.08, 0, 1.2, 0.08, 1.1), '#3a3c3e');
      for (const z of [-0.4, 0.4]) { trim.add(box(-1.7, H + 0.2, z, 0.1, 0.16, 0.1), '#8a6d4a'); trim.add(box(-0.7, H + 0.2, z, 0.1, 0.16, 0.1), '#8a6d4a'); }
      const arm = (x0, y0, x1, y1, z) => { const l = Math.hypot(x1 - x0, y1 - y0); trim.add(box(0, 0, 0, l, 0.045, 0.045).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, H + (y0 + y1) / 2, z), '#2a2b2d'); };
      for (const z of [-0.32, 0.32]) { arm(-1.5, 0.16, -0.5, 0.62, z); arm(-0.5, 0.62, -1.25, 1.12, z * 0.4); }
      trim.add(box(-1.25, H + 1.15, 0, 0.1, 0.05, 1.5), '#3a3c3e');
    }
  }
  if (s.bogies) {
    for (const x of [-L / 2 + 2.8, L / 2 - 2.8]) {
      trim.add(box(x, 0.66, 0, 2.6, 0.34, 2.05), '#25272a');
      for (const dx of [-1.05, 1.05]) for (const z of [-0.76, 0.76]) trim.add(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 14).rotateX(Math.PI / 2).translate(x + dx, 0.46, z), '#3d3f41');
    }
    trim.add(box(0, 0.86, 0, L - 7.6, 0.46, 2.25), '#2f3234'); // (the equipment hung under the floor between them)
    for (let i = -2; i <= 2; i++) trim.add(box(i * 3.2, H + 0.05, 0, 1.2, 0.12, 0.9), '#8f9497'); // (roof vents)
  }
  if (kind === 'bus') busChassis(body, trim, head, tail, L, w, H, F);
  const done = c => { try { return c.finish(); } catch { return null; } };
  return { body: done(body), trim: done(trim), glass: done(glass), head: done(head), tail: done(tail), sign: done(sign) };
}

// A bus below its window line: a block from the kerb to the body with arches round the wheels, the wheels and hubs, the
// bumpers, grilles, mirrors and the air-conditioning pod on the roof.
const AXLE = [3.4, -2.8], ARCH = 0.53, HUB = 0.5;
function busChassis(body, trim, head, tail, L, w, H, F) {
  const y0 = 0.3, outline = [[-L / 2, y0]], a0 = Math.asin((HUB - y0) / ARCH);
  for (const xa of [...AXLE].sort((a, b) => a - b)) // along the bottom, then up and over each wheel's arch
    for (let i = 0; i <= 10; i++) { const a = Math.PI + a0 - (Math.PI + 2 * a0) * i / 10; outline.push([xa + ARCH * Math.cos(a), HUB + ARCH * Math.sin(a)]); }
  outline.push([L / 2, y0], [L / 2, F], [-L / 2, F]); // (counter-clockwise in x, y: each edge's outward side is (dy, -dx))
  for (const sg of [1, -1]) body.add(cap(outline.map(([x, y]) => [x, y, sg * w]), new THREE.Vector3(0, 0, sg), 2));
  for (let i = 0; i < outline.length; i++) {
    const [ax, ay] = outline[i], [bx, by] = outline[(i + 1) % outline.length];
    body.add(panel([ax, ay, -w], [bx, by, -w], [ax, ay, w], [bx, by, w], new THREE.Vector3(by - ay, -(bx - ax), 0)));
  }
  for (const xa of AXLE) {
    trim.add(box(xa, HUB + 0.02, 0, 2 * ARCH, 0.62, 2 * w - 0.8), '#17181a'); // (the wheel well's dark inside)
    for (const z of [-1, 1]) {
      trim.add(new THREE.CylinderGeometry(HUB, HUB, 0.3, 16).rotateX(Math.PI / 2).translate(xa, HUB, z * (w - 0.27)), '#1d1e20');
      trim.add(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 14).rotateX(Math.PI / 2).translate(xa, HUB, z * (w - 0.11)), '#8e9396');
      trim.add(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 10).rotateX(Math.PI / 2).translate(xa, HUB, z * (w - 0.09)), '#5d6265');
    }
  }
  for (const sg of [1, -1]) {
    trim.add(box(sg * (L / 2 + 0.03), 0.42, 0, 0.08, 0.24, 2 * w - 0.04), '#2b2d30'); // bumpers
    if (sg < 0) { // the engine's grille at the back: louvres in a dark frame
      trim.add(box(-L / 2 - 0.01, 0.86, 0, 0.03, 0.62, 2 * w - 0.9), '#202224');
      for (let i = 0; i < 6; i++) trim.add(box(-L / 2 - 0.03, 0.62 + i * 0.095, 0, 0.03, 0.03, 2 * w - 1.0), '#4a4e52');
    }
    trim.add(box(L / 2 + 0.3, H - 0.32, sg * (w + 0.04), 0.55, 0.035, 0.035), '#25272a'); // mirror arms, and the mirrors hanging off them
    trim.add(box(L / 2 + 0.56, H - 0.62, sg * (w + 0.06), 0.05, 0.46, 0.2), '#202224');
  }
  trim.add(box(-1.6, H + 0.13, 0, 3.2, 0.26, 1.8), '#d3d6d7'); trim.add(box(-L / 2 + 1.1, H + 0.06, 0, 1.6, 0.12, 1.2), '#a8adb0');
}

// The view into a saloon through its glass: a pale ceiling with its lights, the far windows, seat backs and grab poles.
// Also the glass's emissive map, so the ceiling lights glow at night.
export function interiorTexture() {
  return makeTex(128, 64, x => {
    const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, '#d9dcd8'); g.addColorStop(0.18, '#9aa3a6'); g.addColorStop(0.55, '#6d7a80'); g.addColorStop(1, '#3a4246');
    x.fillStyle = g; x.fillRect(0, 0, 128, 64);
    x.fillStyle = '#fff6df'; x.fillRect(0, 2, 128, 5);
    x.fillStyle = '#56656c'; x.fillRect(0, 14, 128, 20); // (the far side's windows, darker)
    x.fillStyle = '#2f3a40'; for (const sx of [10, 46, 82, 118]) { x.beginPath(); x.roundRect(sx - 12, 38, 24, 26, 5); x.fill(); }
    x.fillStyle = '#c9a43a'; for (const px of [28, 100]) x.fillRect(px, 7, 2, 57);
  });
}
// A destination display: amber dots in a dark frame, the line number and a destination's worth of blocks.
export function signTexture() {
  return makeTex(128, 24, x => {
    x.fillStyle = '#121212'; x.fillRect(0, 0, 128, 24); x.fillStyle = '#ffb02e';
    const dots = (x0, w0) => { for (let px = x0; px < x0 + w0; px += 2) for (let py = 6; py < 18; py += 2) if ((px * 7 + py * 3) % 5 !== 0) x.fillRect(px, py, 1.4, 1.4); };
    dots(4, 18); for (const [a, b] of [[30, 22], [56, 14], [74, 30], [108, 14]]) dots(a, b);
  });
}
