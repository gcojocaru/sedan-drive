// The cyclists (cyclists.js) on screen, instanced part by part (group `cyclists`, meshes `cyclist_bike`, …): a bike (wheels,
// frame, bars, saddle) in its own colour, and its rider leaning over the bars in their own clothes (pedestrian-figures.js
// palettes), legs turning the pedals with r.phase.
import * as THREE from 'three';
import { SKIN, SHIRT, PANTS, merge } from './pedestrian-figures.js';

const FRAME = ['#c8312b', '#1f3a66', '#141518', '#e8e6e1', '#3f5e44', '#d9b21f', '#8a8f94', '#26667a'].map(c => new THREE.Color(c));
const HIP = [-0.25, 1.02]; // the saddle (x, y) the legs hang from, in bike space (+x forward)

export function cyclistFigures(scene, max, height = () => 0) {
  const group = new THREE.Group(); group.name = 'cyclists'; scene.add(group);
  const wheel = x => new THREE.TorusGeometry(0.34, 0.03, 6, 18).translate(x, 0.34, 0);
  const geo = {
    tyres: merge([wheel(0.55), wheel(-0.52)]),
    bike: merge([new THREE.BoxGeometry(0.9, 0.04, 0.04).rotateZ(-0.12).translate(0.02, 0.72, 0), new THREE.BoxGeometry(0.04, 0.56, 0.04).rotateZ(0.3).translate(-0.17, 0.62, 0),
      new THREE.BoxGeometry(0.04, 0.62, 0.04).rotateZ(-0.35).translate(0.45, 0.62, 0), new THREE.BoxGeometry(0.5, 0.03, 0.03).rotateZ(0.5).translate(-0.33, 0.48, 0), new THREE.BoxGeometry(0.62, 0.03, 0.03).translate(-0.24, 0.34, 0)]),
    bars: merge([new THREE.BoxGeometry(0.04, 0.04, 0.5).translate(0.38, 1.02, 0), new THREE.BoxGeometry(0.24, 0.05, 0.1).translate(-0.25, 0.98, 0)]),
    body: new THREE.CapsuleGeometry(0.16, 0.42, 4, 10).scale(0.8, 1, 1.15).rotateZ(-0.75).translate(0.02, 1.32, 0),
    head: new THREE.SphereGeometry(0.105, 12, 9).translate(0.28, 1.66, 0),
    arms: merge([0.17, -0.17].map(z => new THREE.CapsuleGeometry(0.04, 0.42, 3, 6).rotateZ(-1.05).translate(0.24, 1.25, z))),
    leg: new THREE.CapsuleGeometry(0.065, 0.72, 3, 8).translate(0, -0.42, 0) // (from the hip down to the pedal)
  };
  const mk = (name, g, n, colour) => {
    const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: name === 'bike' ? 0.4 : 0.8, metalness: name === 'bike' ? 0.4 : 0, color: colour ?? '#ffffff' }), n);
    m.name = 'cyclist_' + name; m.count = 0; m.castShadow = true; m.frustumCulled = false;
    if (!colour) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    group.add(m); return m;
  };
  const M = { tyres: mk('tyres', geo.tyres, max, '#1b1c1e'), bike: mk('bike', geo.bike, max), bars: mk('bars', geo.bars, max, '#2a2c2f'), body: mk('body', geo.body, max),
    head: mk('head', geo.head, max), arms: mk('arms', geo.arms, max), leg: mk('leg', geo.leg, max * 2) };
  const base = new THREE.Matrix4(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const pick = (list, r, k) => list[Math.floor(r / k) % list.length];
  return function sync(riders) {
    const n = Math.min(riders.length, max);
    for (let i = 0; i < n; i++) {
      const r = riders[i], lean = r.v > 1 ? 0 : 0.12; // (standing: a foot down, leaning a little)
      base.compose(P.set(r.x, height(r.x, r.z), r.z), q.setFromAxisAngle(up, r.h), one).multiply(m.makeRotationX(lean));
      for (const k of ['tyres', 'bike', 'bars', 'body', 'head', 'arms']) M[k].setMatrixAt(i, base);
      M.bike.setColorAt(i, pick(FRAME, r.look, 1)); M.body.setColorAt(i, pick(SHIRT, r.look, 7)); M.head.setColorAt(i, pick(SKIN, r.look, 97)); M.arms.setColorAt(i, pick(SHIRT, r.look, 7));
      for (const s of [0, 1]) { // a leg from the saddle, swinging round with the cranks
        const a = r.phase + s * Math.PI, swing = 0.35 * Math.sin(a) + 0.2, bend = 0.1 * Math.cos(a);
        M.leg.setMatrixAt(2 * i + s, m.copy(base).multiply(new THREE.Matrix4().makeTranslation(HIP[0], HIP[1], s ? -0.1 : 0.1)).multiply(new THREE.Matrix4().makeRotationZ(swing + bend)));
        M.leg.setColorAt(2 * i + s, pick(PANTS, r.look, 13));
      }
    }
    for (const k in M) { M[k].count = k === 'leg' ? 2 * n : n; M[k].instanceMatrix.needsUpdate = true; if (M[k].instanceColor) M[k].instanceColor.needsUpdate = true; }
  };
}
