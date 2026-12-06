// Advertising and flags on screen (group `street_ads`): the posters in poster boxes, on billboards, boards and Morris
// columns (mesh `ad_lit`, lit from inside at night, and `ad_board`), the painted ads on bare gables (`ad_gable`, faded),
// and flags that wave in the wind (`flags`, flowUniforms) on mapped flagpoles and on town halls and embassies (`flag_poles`).
// The frames, posts and columns themselves are furniture (furniture-mesh.js). Every poster is made up here: invented
// names on a canvas atlas, nobody's real brand.
// addStreetAds(scene, { objects, blds, civic, roadAt, country, seed }, height) → { lit(on) }
import * as THREE from 'three';
import { seeded } from './geom.js';
import { flowUniforms, makeTex } from './world-kit.js';
import { civicFlags, gableAds, flagCode } from './wall-ads.js';

const COLS = 4, ROWS = 2; // poster designs in the atlas
const POSTERS = [ // [background, ink, accent, word, shape]
  ['#f3d33c', '#1b1b1b', '#d2332b', 'SOLÈNE', 'disc'], ['#1d2b4f', '#f5efe0', '#e8a33d', 'NUIT BLEUE', 'bars'],
  ['#e9e4d8', '#2d2a26', '#2f7d5b', 'VERDALE', 'leaf'], ['#c72f39', '#fff6ea', '#1d1d1d', 'ROUGE 9', 'disc'],
  ['#2f6f9f', '#ffffff', '#f2c14e', 'AQUALINE', 'wave'], ['#151515', '#f0f0f0', '#e04f9a', 'NOCTURNE', 'bars'],
  ['#f2a65a', '#2a1c12', '#ffffff', 'CAFÉ ORME', 'disc'], ['#8fb9a8', '#1f2d2a', '#fcf6e6', 'LIGNE 7', 'wave']];
function drawPoster(x, [bg, ink, acc, word, shape], w, h) {
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.fillStyle = acc;
  if (shape === 'disc') { x.beginPath(); x.arc(w * 0.5, h * 0.38, w * 0.3, 0, 7); x.fill(); }
  if (shape === 'bars') for (let i = 0; i < 5; i++) x.fillRect(w * (0.12 + i * 0.16), h * (0.5 - i * 0.07), w * 0.1, h * (0.1 + i * 0.07));
  if (shape === 'leaf') { x.beginPath(); x.ellipse(w * 0.5, h * 0.36, w * 0.16, h * 0.22, 0.6, 0, 7); x.fill(); }
  if (shape === 'wave') for (let i = 0; i < 3; i++) { x.beginPath(); x.lineWidth = h * 0.03; x.strokeStyle = acc; x.moveTo(0, h * (0.25 + i * 0.1)); for (let u = 0; u <= w; u += 8) x.lineTo(u, h * (0.25 + i * 0.1) + Math.sin(u / w * 9 + i) * h * 0.03); x.stroke(); }
  x.fillStyle = ink; x.textAlign = 'center'; x.font = 'bold ' + Math.round(h * 0.12) + 'px Helvetica, Arial, sans-serif';
  x.fillText(word, w / 2, h * 0.74, w * 0.88);
  x.globalAlpha = 0.55; for (let i = 0; i < 3; i++) x.fillRect(w * 0.2, h * (0.81 + i * 0.045), w * (0.6 - i * 0.12), h * 0.018); x.globalAlpha = 1;
}

// National flags, drawn by pattern: stripes down (v) or across (h), a Nordic cross, or one of a few drawn by hand.
const V = (...c) => ({ v: c }), Hz = (...c) => ({ h: c }), N = (...c) => ({ nordic: c });
const FLAGS = { FR: V('#0055a4', '#fff', '#ef4135'), IT: V('#009246', '#fff', '#ce2b37'), BE: V('#1a1a1a', '#fdda24', '#ef3340'), IE: V('#169b62', '#fff', '#ff883e'),
  RO: V('#002b7f', '#fcd116', '#ce1126'), MD: V('#0046ae', '#ffd200', '#cc092f'), MX: V('#006847', '#fff', '#ce1126'), PE: V('#d91023', '#fff', '#d91023'), NG: V('#008751', '#fff', '#008751'),
  DE: Hz('#1a1a1a', '#dd0000', '#ffce00'), NL: Hz('#ae1c28', '#fff', '#21468b'), RU: Hz('#fff', '#0039a6', '#d52b1e'), AT: Hz('#c8102e', '#fff', '#c8102e'), PL: Hz('#fff', '#dc143c'),
  UA: Hz('#0057b7', '#ffd700'), LU: Hz('#ed2939', '#fff', '#00a1de'), HU: Hz('#cd2a3e', '#fff', '#436f4d'), BG: Hz('#fff', '#00966e', '#d62612'), LT: Hz('#fdb913', '#006a44', '#c1272d'),
  EE: Hz('#0072ce', '#1a1a1a', '#fff'), ES: Hz('#aa151b', '#f1bf00', '#f1bf00', '#aa151b'), LV: Hz('#9e3039', '#9e3039', '#fff', '#9e3039', '#9e3039'), AR: Hz('#74acdf', '#fff', '#74acdf'),
  CO: Hz('#fcd116', '#fcd116', '#003893', '#ce1126'), IN: Hz('#ff9933', '#fff', '#138808'), SE: N('#006aa7', '#fecc00'), DK: N('#c8102e', '#fff'), FI: N('#fff', '#002f6c'),
  NO: N('#ba0c2f', '#fff', '#00205b'), IS: N('#02529c', '#fff', '#dc1e35'), CH: { draw: (x, w, h) => { x.fillStyle = '#da291c'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(w * 0.44, h * 0.2, w * 0.12, h * 0.6); x.fillRect(w * 0.3, h * 0.42, w * 0.4, h * 0.16); } },
  JP: { draw: (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#bc002d'; x.beginPath(); x.arc(w / 2, h / 2, h * 0.3, 0, 7); x.fill(); } },
  EU: { draw: (x, w, h) => { x.fillStyle = '#003399'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffcc00'; for (let i = 0; i < 12; i++) { x.beginPath(); x.arc(w / 2 + Math.sin(i * Math.PI / 6) * h / 3, h / 2 - Math.cos(i * Math.PI / 6) * h / 3, h * 0.045, 0, 7); x.fill(); } } },
  CN: { draw: (x, w, h) => { x.fillStyle = '#de2910'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffde00'; star(x, w * 0.17, h * 0.27, h * 0.15); } },
  CZ: { draw: (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h / 2); x.fillStyle = '#d7141a'; x.fillRect(0, h / 2, w, h / 2); x.fillStyle = '#11457e'; x.beginPath(); x.moveTo(0, 0); x.lineTo(w / 2, h / 2); x.lineTo(0, h); x.fill(); } },
  US: { draw: (x, w, h) => { for (let i = 0; i < 13; i++) { x.fillStyle = i % 2 ? '#fff' : '#b22234'; x.fillRect(0, i * h / 13, w, h / 13 + 1); } x.fillStyle = '#3c3b6e'; x.fillRect(0, 0, w * 0.4, h * 7 / 13);
    x.fillStyle = '#fff'; for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) x.fillRect(w * (0.03 + c * 0.063), h * (0.05 + r * 0.1), 2, 2); } },
  CA: { draw: (x, w, h) => { x.fillStyle = '#d80621'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(w / 4, 0, w / 2, h); x.fillStyle = '#d80621'; star(x, w / 2, h / 2, h * 0.28); } },
  GB: { draw: (x, w, h) => { x.fillStyle = '#012169'; x.fillRect(0, 0, w, h); const line = (c, lw, a, b) => { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); };
    line('#fff', h * 0.2, [0, 0], [w, h]); line('#fff', h * 0.2, [w, 0], [0, h]); line('#c8102e', h * 0.07, [0, 0], [w, h]); line('#c8102e', h * 0.07, [w, 0], [0, h]);
    x.fillStyle = '#fff'; x.fillRect(w * 0.42, 0, w * 0.16, h); x.fillRect(0, h * 0.37, w, h * 0.26); x.fillStyle = '#c8102e'; x.fillRect(w * 0.45, 0, w * 0.1, h); x.fillRect(0, h * 0.4, w, h * 0.2); } } };
function star(x, cx, cy, r) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.4 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.fill(); }
function drawFlag(x, f, w, h) {
  if (f.draw) return f.draw(x, w, h);
  const c = f.v ?? f.h ?? f.nordic;
  if (f.nordic) { x.fillStyle = c[0]; x.fillRect(0, 0, w, h); x.fillStyle = c[1]; x.fillRect(w * 0.3, 0, h * 0.25, h); x.fillRect(0, h * 0.375, w, h * 0.25);
    if (c[2]) { x.fillStyle = c[2]; x.fillRect(w * 0.33, 0, h * 0.13, h); x.fillRect(0, h * 0.435, w, h * 0.13); } return; }
  c.forEach((col, i) => { x.fillStyle = col; f.v ? x.fillRect(i * w / c.length, 0, w / c.length + 1, h) : x.fillRect(0, i * h / c.length, w, h / c.length + 1); });
}
export const hasFlag = code => !!FLAGS[code];

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Nv = new THREE.Vector3();
function quad(B, m, corners, n, [u0, v0, u1, v1]) { // corners: four local [x, y, z], counter-clockwise from bottom left seen from n; uv: the cell
  const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  Nv.set(...n).transformDirection(m);
  for (const i of [0, 1, 2, 0, 2, 3]) { P.set(...corners[i]).applyMatrix4(m); B.p.push(P.x, P.y, P.z); B.n.push(Nv.x, Nv.y, Nv.z); B.uv.push(...uv[i]); }
}
const cell = (k, a = 0, b = 1) => { const c = k % COLS, r = Math.floor(k / COLS) % ROWS; return [(c + a) / COLS, 1 - (r + 1) / ROWS, (c + b) / COLS, 1 - r / ROWS]; };
const both = (B, m, x0, x1, y0, y1, d, k) => { // a poster on each face of a panel d either side of local z = 0
  quad(B, m, [[x0, y0, d], [x1, y0, d], [x1, y1, d], [x0, y1, d]], [0, 0, 1], cell(k));
  quad(B, m, [[x1, y0, -d], [x0, y0, -d], [x0, y1, -d], [x1, y1, -d]], [0, 0, -1], cell(k + 3));
};

export function addStreetAds(scene, { objects, blds, civic, roadAt, country, seed }, height) {
  const rnd = seeded(seed), group = new THREE.Group(); group.name = 'street_ads'; scene.add(group);
  const LIT = { p: [], n: [], uv: [] }, BOARD = { p: [], n: [], uv: [] }, GABLE = { p: [], n: [], uv: [] };
  for (const o of objects) {
    const k = Math.floor(rnd() * COLS * ROWS); M.makeRotationY(o.h).setPosition(o.x, height(o.x, o.z), o.z);
    if (o.kind === 'poster_box') both(LIT, M, -0.58, 0.58, 0.55, 2.25, 0.076, k);
    if (o.kind === 'billboard') both(LIT, M, -2, 2, 2.6, 5.4, 0.13, k);
    if (o.kind === 'board') both(BOARD, M, -0.55, 0.55, 0.7, 2.1, 0.05, k);
    if (o.kind === 'ad_column') for (let j = 0; j < 16; j++) { // four posters round the drum, four facets each
      const a0 = j / 16 * Math.PI * 2, a1 = (j + 1) / 16 * Math.PI * 2, r = 0.6, am = (a0 + a1) / 2, q = j % 4;
      quad(LIT, M, [[Math.cos(a1) * r, 0.55, Math.sin(a1) * r], [Math.cos(a0) * r, 0.55, Math.sin(a0) * r], [Math.cos(a0) * r, 2.75, Math.sin(a0) * r], [Math.cos(a1) * r, 2.75, Math.sin(a1) * r]], // (a1 on the left, seen from outside)
        [Math.cos(am), 0, Math.sin(am)], cell(k + (j >> 2), (3 - q) / 4, (4 - q) / 4));
    }
  }
  M.identity();
  for (const g of gableAds(blds, rnd)) {
    if ((g.bx - g.ax) * g.nz - (g.bz - g.az) * g.nx < 0) [g.ax, g.az, g.bx, g.bz] = [g.bx, g.bz, g.ax, g.az]; // (a on the left, seen from the street)
    quad(GABLE, M, [[g.ax + g.nx * 0.06, g.y0, g.az + g.nz * 0.06], [g.bx + g.nx * 0.06, g.y0, g.bz + g.nz * 0.06], [g.bx + g.nx * 0.06, g.y1, g.bz + g.nz * 0.06], [g.ax + g.nx * 0.06, g.y1, g.az + g.nz * 0.06]], [g.nx, 0, g.nz], cell(Math.floor(rnd() * 8)));
  }
  const atlas = makeTex(256 * COLS, 320 * ROWS, x => POSTERS.forEach((p, i) => { x.save(); x.translate((i % COLS) * 256, Math.floor(i / COLS) * 320); drawPoster(x, p, 256, 320); x.restore(); }));
  atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
  const lit = new THREE.MeshStandardMaterial({ map: atlas, emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: 0, roughness: 0.25 });
  const mesh = (B, mat, name) => { if (!B.p.length) return; const g = new THREE.BufferGeometry(); for (const [a, n] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(a, new THREE.Float32BufferAttribute(B[a === 'position' ? 'p' : a === 'normal' ? 'n' : 'uv'], n));
    const m = new THREE.Mesh(g, mat); m.name = name; m.receiveShadow = true; group.add(m); return m; };
  mesh(LIT, lit, 'ad_lit'); mesh(BOARD, new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.7 }), 'ad_board');
  mesh(GABLE, new THREE.MeshStandardMaterial({ map: atlas, color: '#d6cfc2', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }), 'ad_gable');
  flags(group, objects, civicFlags(blds, civic, roadAt, country), flagCode(country), height);
  return { lit: on => { lit.emissiveIntensity = on ? 0.6 : 0; } };
}

// Each flag a strip of quads pinned along one edge (wave.x: 0 there, 1 at the free edge), waving about its own normal.
function flags(group, objects, civic, home, height) {
  const codes = Object.keys(FLAGS), FC = 8, FR = Math.ceil(codes.length / FC);
  const B = { p: [], n: [], uv: [], w: [] }, POLES = [];
  const flag = (code, o, u, v, pinU) => { // o: the pinned corner (top, at the pole); u, v: the flag's two sides as vectors
    const i = codes.indexOf(code); if (i < 0) return;
    const c = i % FC, r = Math.floor(i / FC), n = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize(), S = 8, ph = o[0] * 0.3 + o[2] * 0.7;
    for (let s = 0; s < S; s++) for (const [a, b] of [[s, 0], [s + 1, 0], [s + 1, 1], [s, 0], [s + 1, 1], [s, 1]]) {
      const [fu, fv] = pinU ? [a / S, b] : [b, a / S]; // (the strip runs away from the pinned edge)
      B.p.push(o[0] + u[0] * fu + v[0] * fv, o[1] + u[1] * fu + v[1] * fv, o[2] + u[2] * fu + v[2] * fv); B.n.push(n.x, n.y, n.z);
      B.uv.push((c + fu) / FC, 1 - (r + fv) / FR); B.w.push(pinU ? fu : fv, ph);
    }
  };
  const wind = [0.8, 0, 0.6]; // (downwind, as the trees lean: world-kit.js SWAY_GLSL)
  for (const o of objects) if (o.kind === 'flagpole') { const y = height(o.x, o.z) + 8.9; flag(o.flag ?? home, [o.x, y, o.z], [wind[0] * 1.8, 0, wind[2] * 1.8], [0, -1.2, 0], true); }
  for (const f of civic) { // a pole out of the wall at 30° up, the flag hanging under it
    const base = [f.x + f.nx * 0.05, f.y, f.z + f.nz * 0.05], tip = [f.x + f.nx * 1.6, f.y + 0.9, f.z + f.nz * 1.6];
    POLES.push([base, tip]); flag(f.flag, [f.x + f.nx * 0.3, f.y + 0.12, f.z + f.nz * 0.3], [f.nx * 1.25, 0.72, f.nz * 1.25], [0, -0.95, 0], false);
  }
  if (!B.p.length) return;
  const tex = makeTex(96 * FC, 64 * FR, x => codes.forEach((k, i) => { x.save(); x.translate((i % FC) * 96, Math.floor(i / FC) * 64); drawFlag(x, FLAGS[k], 96, 64); x.restore(); }));
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2)); g.setAttribute('wave', new THREE.Float32BufferAttribute(B.w, 2));
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, flowUniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float flowTime, flowWind;\nattribute vec2 wave;').replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed += objectNormal * sin(wave.x * 6.0 - flowTime * (3.0 + 5.0 * flowWind) + wave.y) * wave.x * (0.05 + 0.14 * flowWind);`);
  };
  mat.customProgramCacheKey = () => 'flag';
  const m = new THREE.Mesh(g, mat); m.name = 'flags'; m.castShadow = true; group.add(m);
  if (POLES.length) { // the wall poles, one merged mesh
    const parts = POLES.map(([a, b]) => { const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), L = A.distanceTo(Bv);
      return new THREE.CylinderGeometry(0.025, 0.025, L, 6).translate(0, L / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize())).translate(...a); });
    const pos = [], nor = []; for (const p of parts) { const q = p.toNonIndexed(); pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const pm = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: '#d9d6cf', metalness: 0.5, roughness: 0.4 })); pm.name = 'flag_poles'; group.add(pm);
  }
}
