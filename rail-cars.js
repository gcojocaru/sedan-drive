// The trams and trains (rail-traffic.js) on screen: per kind, instanced car bodies in their line's livery, a band of
// windows that glows warm at night, the dark underframe and bogies, and on trams a pantograph on the roof (group
// `rail_cars`, meshes `tram_body`, `tram_glass`, …).
// railCarsView(group, lines, height, kinds, name) → sync(cars, lit): height(x, z, y) is the level they run on (world.js
// driveHeight); kinds: the vehicles to draw (rail-traffic.js KINDS, or buses.js { bus: BUS }: wheels, a lit destination
// sign, the line's own `colour` when it has one); name: the group's.
import * as THREE from 'three';
import { KINDS } from './rail-traffic.js';
import { makeTex } from './world-kit.js';

const LIVERY = { tram: ['#ece6d6', '#c42a2e', '#1f5fa8', '#2f8f4e', '#f2f2ee'], train: ['#d7dadb', '#2b4f8a', '#b8322a', '#e3cf45', '#f0f0ee'], bus: ['#2f7d5b', '#e9e6dc', '#2a5fa8', '#c8312b', '#f2f2ee'] };
const box = (l, h, w, y) => new THREE.BoxGeometry(l, h, w).translate(0, y + h / 2, 0);
const wheels = (L, W) => { // a bus's four wheels, as one geometry
  const pos = [], nor = [], idx = [];
  for (const x of [L / 2 - 2.6, -L / 2 + 3.2]) for (const z of [W / 2 - 0.25, -W / 2 + 0.25]) {
    const c = new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14).rotateX(Math.PI / 2).translate(x, 0.5, z), n = pos.length / 3;
    pos.push(...c.attributes.position.array); nor.push(...c.attributes.normal.array); idx.push(...c.index.array.map(i => i + n));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
};

export function railCarsView(group, lines, height, kinds = KINDS, name = 'rail_cars') {
  const root = new THREE.Group(); root.name = name; group.add(root);
  const panes = makeTex(64, 32, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#2a2d30'; x.fillRect(0, 0, 7, 32); x.fillRect(0, 0, 64, 3); x.fillRect(0, 29, 64, 3); }); // a window: glass inside a frame (light, so the glass colour shows through)
  panes.repeat.set(6, 1); // (six windows a car side; the ends get the same, as their windscreens)
  const sides = makeTex(128, 64, x => { // the body in white, so the livery tints it: a dark skirt, a roof line, and a double door
    x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#3b3d40'; x.fillRect(0, 56, 128, 8); x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, 128, 2);
    x.strokeStyle = '#6d6f72'; x.lineWidth = 1.5; x.strokeRect(52, 8, 24, 48); x.beginPath(); x.moveTo(64, 8); x.lineTo(64, 56); x.stroke();
  });
  const glass = new THREE.MeshStandardMaterial({ color: '#1c2226', map: panes, roughness: 0.15, metalness: 0.3, emissive: '#ffd9a0', emissiveMap: panes, emissiveIntensity: 0 });
  const views = {};
  for (const [kind, k] of Object.entries(kinds)) {
    const mine = lines.filter(l => l.kind === kind); if (!mine.length) continue;
    const max = mine.reduce((n, l) => n + (Math.ceil((l.L + k.cars * (k.len + k.gap)) / (k.spacing ?? k.v * l.every)) + 1) * k.cars, 0);
    const H = k.height, W = k.width, L = k.len, floor = k.floor ?? (kind === 'tram' ? 0.35 : 1.1);
    const parts = [
      ['body', box(L, H - floor, W, floor), new THREE.MeshStandardMaterial({ map: sides, roughness: 0.45, metalness: 0.2 }), true],
      ['glass', box(L + 0.04, H * 0.32, W + 0.04, floor + (H - floor) * 0.3), glass, false],
      ['under', box(L - 1, floor + 0.1, W - 0.5, 0.05), new THREE.MeshStandardMaterial({ color: '#202224', roughness: 0.8 }), false],
      ...(k.wheels ? [['wheels', wheels(L, W), new THREE.MeshStandardMaterial({ color: '#1b1c1e', roughness: 0.85 }), false],
        ['sign', box(0.06, 0.32, W - 0.7, H - 0.45).translate(L / 2 + 0.02, 0, 0), new THREE.MeshStandardMaterial({ color: '#2a2210', emissive: '#ffb02e', emissiveIntensity: 1.2 }), false]] : []),
      ...(kind === 'tram' ? [['roof', box(4.2, 0.4, 1.7, H), new THREE.MeshStandardMaterial({ color: '#8f9396', roughness: 0.6 }), false], ['pantograph', box(1.8, 0.5, 1.3, H + 0.4), new THREE.MeshStandardMaterial({ color: '#2e3032', roughness: 0.6, metalness: 0.5 }), false]] : [])
    ].map(([name, geo, mat, paint]) => {
      const m = new THREE.InstancedMesh(geo, mat, max); m.name = kind + '_' + name; m.count = 0; m.frustumCulled = false; m.castShadow = name === 'body'; m.receiveShadow = true;
      if (paint) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
      root.add(m); return m;
    });
    views[kind] = { parts, colors: lines.map(l => new THREE.Color(l.colour ?? LIVERY[kind][Math.floor(l.seed * 97) % LIVERY[kind].length])) };
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  let level = new Map(); // (each car's height last frame, so one on a viaduct stays on it)
  return function sync(cars, lit) {
    glass.emissiveIntensity = lit ? 0.9 : 0;
    const next = new Map(), n = {};
    for (const c of cars) {
      const v = views[c.kind]; if (!v) continue;
      const i = n[c.kind] = (n[c.kind] ?? -1) + 1; if (i >= v.parts[0].instanceMatrix.count) continue;
      const y = height(c.x, c.z, level.get(c.id)); next.set(c.id, y);
      M.compose(P.set(c.x, y, c.z), Q.setFromAxisAngle(up, c.h), one);
      for (const m of v.parts) m.setMatrixAt(i, M);
      v.parts[0].setColorAt(i, v.colors[c.line]);
    }
    level = next;
    for (const [kind, v] of Object.entries(views)) for (const m of v.parts) {
      m.count = (n[kind] ?? -1) + 1; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  };
}
