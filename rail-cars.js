// The trams and trains (rail-traffic.js) and buses (buses.js) on screen: per kind, instanced car bodies (transit-models.js)
// in their line's livery, with a band of windows into a saloon that glows warm at night, doors, roof gear, bogies or
// wheels, and on each driver's end a windscreen, a lit destination sign and lamps: headlamps on the leading end, red on
// the last (group `rail_cars`, meshes `tram_body`, `tram_trim`, `tram_glass`, `tram_head`, `tram_tail`, `tram_sign`, and
// the same with `cab_` for the cars with a driver's end, `tram_cab_body`, …).
// railCarsView(group, lines, height, kinds, name) → sync(cars, lit): height(x, z, y) is the level they run on (world.js
// driveHeight); kinds: the vehicles to draw (rail-traffic.js KINDS, or buses.js { bus: BUS }, the line's own `colour`
// when it has one); name: the group's.
import * as THREE from 'three';
import { KINDS, carEnd } from './rail-traffic.js';
import { transitModel, interiorTexture, signTexture } from './transit-models.js';

const LIVERY = { tram: ['#ece6d6', '#c42a2e', '#1f5fa8', '#2f8f4e', '#f2f2ee'], train: ['#d7dadb', '#2b4f8a', '#b8322a', '#e3cf45', '#f0f0ee'], bus: ['#2f7d5b', '#e9e6dc', '#2a5fa8', '#c8312b', '#f2f2ee'] };
// lamps as traffic-cars.js has them: headlamps past the night bloom's threshold, tails a deep red that never blooms
const HEAD_ON = new THREE.Color(3.3, 3.15, 2.75), HEAD_DAY = new THREE.Color(1.25, 1.22, 1.12), OFF = new THREE.Color('#77797b'), TAIL = new THREE.Color(0.9, 0.012, 0.008), TAIL_DAY = new THREE.Color('#9a1414'), TAIL_OFF = new THREE.Color('#4a1010');
let shared; // (the textures, made once)

export function railCarsView(group, lines, height, kinds = KINDS, name = 'rail_cars') {
  const root = new THREE.Group(); root.name = name; group.add(root);
  shared ??= { inside: interiorTexture(), sign: signTexture() };
  const mats = {
    body: new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.25 }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 }),
    glass: new THREE.MeshStandardMaterial({ color: '#7f8f96', map: shared.inside, roughness: 0.12, metalness: 0.35, emissive: '#ffd9a0', emissiveMap: shared.inside, emissiveIntensity: 0 }),
    head: new THREE.MeshBasicMaterial(), tail: new THREE.MeshBasicMaterial(),
    sign: new THREE.MeshBasicMaterial({ map: shared.sign, color: new THREE.Color(1.4, 1.4, 1.4) })
  };
  const views = {};
  for (const [kind, k] of Object.entries(kinds)) {
    const mine = lines.filter(l => l.kind === kind); if (!mine.length) continue;
    const max = mine.reduce((n, l) => n + (Math.ceil((l.L + k.cars * (k.len + k.gap)) / (k.spacing ?? k.v * l.every)) + 1) * k.cars, 0);
    const variants = {};
    for (const cab of k.cars > 1 ? [false, true] : [true]) {
      const geo = transitModel(kind, k, cab), parts = {};
      for (const [part, g] of Object.entries(geo)) {
        if (!g) continue;
        const m = new THREE.InstancedMesh(g, mats[part], max); m.name = kind + (cab && k.cars > 1 ? '_cab_' : '_') + part; m.count = 0; m.frustumCulled = false;
        m.castShadow = part === 'body' || part === 'trim'; m.receiveShadow = part === 'body' || part === 'trim';
        if (['body', 'head', 'tail'].includes(part)) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
        root.add(m); parts[part] = m;
      }
      variants[cab ? 'cab' : 'plain'] = parts;
    }
    views[kind] = { k, variants, colors: lines.map(l => new THREE.Color(l.colour ?? LIVERY[kind][Math.floor(l.seed * 97) % LIVERY[kind].length])) };
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const all = Object.values(views).flatMap(v => Object.values(v.variants).flatMap(p => Object.values(p)));
  let level = new Map(); // (each car's height last frame, so one on a viaduct stays on it)
  return function sync(cars, lit) {
    mats.glass.emissiveIntensity = lit ? 0.9 : 0;
    for (const m of all) m.count = 0;
    const next = new Map();
    for (const c of cars) {
      const v = views[c.kind]; if (!v) continue;
      const end = carEnd(c, v.k.cars), parts = v.variants[end ? 'cab' : 'plain'], i = parts.body.count; if (i >= parts.body.instanceMatrix.count) continue;
      const y = height(c.x, c.z, level.get(c.id)); next.set(c.id, y);
      M.compose(P.set(c.x, y, c.z), Q.setFromAxisAngle(up, c.h + (end < 0 ? Math.PI : 0)), one); // (the last car's cab faces back)
      for (const m of Object.values(parts)) m.setMatrixAt(m.count++, M);
      parts.body.setColorAt(i, v.colors[c.line]);
      const leads = end > 0, bus = v.k.cars <= 1;
      parts.head?.setColorAt(i, leads ? (lit ? HEAD_ON : HEAD_DAY) : OFF);
      parts.tail?.setColorAt(i, bus || !leads ? (lit ? TAIL : bus ? TAIL_OFF : TAIL_DAY) : TAIL_OFF);
    }
    level = next;
    for (const m of all) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  };
}
