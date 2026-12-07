// The cyclists (cyclists.js) on screen, instanced part by part (group `cyclists`): a bike in its own colour (`cyclist_bike`:
// a diamond frame of tubes, fork, stays, mudguards), its tyres (`cyclist_tyres`), the spoked wheels turning as it rolls
// (`cyclist_wheels`), the crank and pedals turning with r.phase (`cyclist_crank`), bars, stem and saddle (`cyclist_bars`);
// the rider leaning over the bars in their own clothes (pedestrian-figures.js palettes): torso (`cyclist_body`), head,
// neck and hands (`cyclist_head`), arms bent to the grips (`cyclist_arms`), thighs and shins (`cyclist_leg`, four a rider)
// on the pedals (cyclists.js pedalLeg), shoes (`cyclist_shoes`) and, on about half of them, a helmet (`cyclist_helmet`),
// the others their hair (`cyclist_hair`).
import * as THREE from 'three';
import { SKIN, SHIRT, PANTS, HAIR, merge } from './pedestrian-figures.js';
import { RIDE, pedalLeg } from './cyclists.js';

const FRAME = ['#c8312b', '#1f3a66', '#141518', '#e8e6e1', '#3f5e44', '#d9b21f', '#8a8f94', '#26667a'].map(c => new THREE.Color(c));
const HELMET = ['#e8e6e1', '#141518', '#c8312b', '#2a5fa8', '#d9b21f', '#3f9e5a'].map(c => new THREE.Color(c));
const { wheel: R, rear: RA, front: FA, bb: BB } = RIDE, HIP = RIDE.hip;
const ST = [BB[0] - 0.16, BB[1] + 0.53], HT = [[0.42, 0.84], [0.47, 0.64]], GRIP = [0.33, 1.0, 0.27], SHOULDER = [0.03, 1.43, 0.18];
const ROLL = Math.PI * 2 * 5 / (Math.PI * 2 * R); // (wheel turns a pedal turn: one every 5 m, as cyclists.js turns them)
const LEG = 0.4; // (the leg capsule's length, stretched to each bone)

// a round tube from a to b ([x, y, z]), radius r
function tube(a, b, r, seg = 6) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], (b[2] ?? 0) - (a[2] ?? 0)), l = d.length();
  const g = new THREE.CylinderGeometry(r, r, l, seg, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ((a[2] ?? 0) + (b[2] ?? 0)) / 2);
}
const both = (f, w) => [f(w), f(-w)];

function bikeGeometry() {
  const fork = HT[1], rear = [RA, R], front = [FA, R];
  const guard = (x, from, arc) => new THREE.TorusGeometry(R + 0.05, 0.012, 3, 12, arc).rotateZ(from).translate(x, R, 0).scale(1, 1, 3.5);
  return {
    bike: merge([tube(ST, [HT[0][0], HT[0][1] - 0.03], 0.019), tube(BB, fork, 0.022), tube(BB, [ST[0] + 0.03, ST[1] + 0.09], 0.017), tube(HT[0], HT[1], 0.022),
      ...both(z => tube([BB[0], BB[1], z * 0.5], [rear[0], rear[1], z], 0.012), 0.06), ...both(z => tube([ST[0] + 0.01, ST[1] - 0.03, z * 0.3], [rear[0], rear[1], z], 0.011), 0.06),
      ...both(z => tube([fork[0], fork[1], z * 0.6], [front[0], front[1], z], 0.013), 0.05),
      guard(RA, 1.3, 1.9), guard(FA, 0.35, 2), new THREE.CylinderGeometry(0.035, 0.035, 0.08, 8).rotateX(Math.PI / 2).translate(BB[0], BB[1], 0)]),
    tyres: merge([rear, front].map(([x]) => new THREE.TorusGeometry(R - 0.017, 0.019, 6, 24).translate(x, R, 0))),
    wheels: merge([new THREE.TorusGeometry(R - 0.04, 0.012, 4, 24), new THREE.CylinderGeometry(0.025, 0.025, 0.1, 8).rotateX(Math.PI / 2),
      ...Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, z = i % 2 ? 0.035 : -0.035; return tube([0, 0, z], [Math.cos(a) * (R - 0.045), Math.sin(a) * (R - 0.045), 0], 0.0035, 3); })]),
    crank: merge([new THREE.CylinderGeometry(0.095, 0.095, 0.008, 16).rotateX(Math.PI / 2).translate(0, 0, 0.06),
      tube([0, 0, 0.075], [RIDE.crank, 0, 0.085], 0.012, 4), tube([0, 0, -0.075], [-RIDE.crank, 0, -0.085], 0.012, 4),
      new THREE.BoxGeometry(0.09, 0.02, 0.08).translate(RIDE.crank, 0, 0.13), new THREE.BoxGeometry(0.09, 0.02, 0.08).translate(-RIDE.crank, 0, -0.13)]),
    bars: merge([tube(HT[0], [HT[0][0] - 0.02, HT[0][1] + 0.12], 0.016), tube([HT[0][0] - 0.02, HT[0][1] + 0.12], [GRIP[0] + 0.05, GRIP[1] + 0.03], 0.016),
      ...both(z => tube([GRIP[0] + 0.05, GRIP[1] + 0.03, 0], [GRIP[0], GRIP[1], z], 0.012), GRIP[2] - 0.05), ...both(z => tube([GRIP[0], GRIP[1], z], [GRIP[0] - 0.02, GRIP[1], z * 1.2], 0.018), GRIP[2] - 0.05),
      tube([ST[0] + 0.03, ST[1] + 0.09], [HIP[0] + 0.02, HIP[1] - 0.1], 0.013), new THREE.BoxGeometry(0.26, 0.05, 0.14).scale(1, 1, 1).translate(HIP[0] + 0.02, HIP[1] - 0.075, 0),
      new THREE.BoxGeometry(0.1, 0.05, 0.08).translate(HIP[0] + 0.14, HIP[1] - 0.075, 0)])
  };
}

function riderGeometry() {
  const S = SHOULDER, neck = [S[0] + 0.07, S[1] + 0.08], head = [S[0] + 0.13, S[1] + 0.2];
  const arm = z => { const s = [S[0], S[1], z * S[2]], g = [GRIP[0] - 0.02, GRIP[1] + 0.02, z * (GRIP[2] - 0.03)], e = [(s[0] + g[0]) / 2 - 0.04, (s[1] + g[1]) / 2 - 0.02, z * (S[2] + 0.06)];
    return [tube(s, e, 0.045, 7), tube(e, g, 0.038, 7), new THREE.SphereGeometry(0.045, 7, 5).translate(...s), new THREE.SphereGeometry(0.04, 6, 5).translate(...e)]; };
  const torso = new THREE.Vector2(S[0] - HIP[0], S[1] - HIP[1]), tl = torso.length();
  return {
    body: merge([new THREE.CapsuleGeometry(0.15, tl - 0.12, 4, 10).scale(0.8, 1, 1.08).rotateZ(-Math.atan2(torso.x, torso.y)).translate((S[0] + HIP[0]) / 2, (S[1] + HIP[1]) / 2 - 0.02, 0),
      new THREE.SphereGeometry(0.135, 10, 7).scale(1.1, 0.85, 1.25).translate(HIP[0] + 0.02, HIP[1] + 0.03, 0)]),
    head: merge([new THREE.SphereGeometry(0.1, 12, 9).scale(1.05, 1.1, 0.95).translate(head[0], head[1], 0), tube([S[0] + 0.02, S[1] + 0.02], neck, 0.05, 7),
      ...both(z => new THREE.SphereGeometry(0.042, 7, 5).scale(1.2, 0.9, 1).translate(GRIP[0] - 0.01, GRIP[1] + 0.02, z), GRIP[2] - 0.03)]),
    hair: new THREE.SphereGeometry(0.108, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(1.08, 1.05, 1).rotateZ(-0.35).translate(head[0] - 0.015, head[1] + 0.012, 0),
    helmet: new THREE.SphereGeometry(0.12, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1.2, 0.95, 1.02).rotateZ(-0.25).translate(head[0] - 0.01, head[1] + 0.02, 0),
    arms: merge([...arm(1), ...arm(-1)]),
    leg: new THREE.CapsuleGeometry(0.06, LEG - 0.12, 3, 8).translate(0, -LEG / 2, 0), // (from the joint down, stretched to the bone)
    shoes: new THREE.BoxGeometry(0.24, 0.075, 0.095).translate(0.05, -0.035, 0)
  };
}

export function cyclistFigures(scene, max, height = () => 0) {
  const group = new THREE.Group(); group.name = 'cyclists'; scene.add(group);
  const geo = { ...bikeGeometry(), ...riderGeometry() };
  const mk = (name, n, colour, metal = 0) => {
    const m = new THREE.InstancedMesh(geo[name], new THREE.MeshStandardMaterial({ roughness: metal ? 0.35 : 0.8, metalness: metal, color: colour ?? '#ffffff' }), n);
    m.name = 'cyclist_' + name; m.count = 0; m.castShadow = name !== 'wheels'; m.frustumCulled = false;
    if (!colour) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    group.add(m); return m;
  };
  const M = { tyres: mk('tyres', max, '#1b1c1e'), wheels: mk('wheels', max * 2, '#b9bdc1', 0.7), crank: mk('crank', max, '#55595e', 0.6), bike: mk('bike', max, null, 0.4),
    bars: mk('bars', max, '#2a2c2f', 0.3), body: mk('body', max), head: mk('head', max), helmet: mk('helmet', max), hair: mk('hair', max), arms: mk('arms', max), leg: mk('leg', max * 4), shoes: mk('shoes', max * 2, '#1f2023') };
  const base = new THREE.Matrix4(), m = new THREE.Matrix4(), t = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const pick = (list, r, k) => list[Math.floor(r / k) % list.length];
  const bone = (mesh, j, a, b, z, colour) => { // a capsule from joint a down to b ([x, y]), at side z
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    mesh.setMatrixAt(j, m.copy(base).multiply(t.compose(P.set(a[0], a[1], z), q.setFromAxisAngle(S.set(0, 0, 1), Math.atan2(dx, -dy)), S.set(1, l / LEG, 1))));
    mesh.setColorAt(j, colour);
  };
  return function sync(riders) {
    const n = Math.min(riders.length, max); let hats = 0, hairs = 0;
    for (let i = 0; i < n; i++) {
      const r = riders[i], lean = r.v > 1 ? 0 : 0.12; // (standing: a foot down, leaning a little)
      base.compose(P.set(r.x, height(r.x, r.z), r.z), q.setFromAxisAngle(up, r.h), one).multiply(m.makeRotationX(lean));
      for (const k of ['tyres', 'bike', 'bars', 'body', 'head', 'arms']) M[k].setMatrixAt(i, base);
      const shirt = pick(SHIRT, r.look, 7), pants = pick(PANTS, r.look, 13);
      M.bike.setColorAt(i, pick(FRAME, r.look, 1)); M.body.setColorAt(i, shirt); M.head.setColorAt(i, pick(SKIN, r.look, 97)); M.arms.setColorAt(i, shirt);
      if (Math.floor(r.look / 3) % 2) { M.helmet.setMatrixAt(hats, base); M.helmet.setColorAt(hats++, pick(HELMET, r.look, 5)); }
      else { M.hair.setMatrixAt(hairs, base); M.hair.setColorAt(hairs++, pick(HAIR, r.look, 11)); }
      for (const [j, x] of [RA, FA].entries()) M.wheels.setMatrixAt(2 * i + j, m.copy(base).multiply(t.makeTranslation(x, R, 0)).multiply(new THREE.Matrix4().makeRotationZ(-r.phase * ROLL)));
      M.crank.setMatrixAt(i, m.copy(base).multiply(t.makeTranslation(BB[0], BB[1], 0)).multiply(new THREE.Matrix4().makeRotationZ(-r.phase)));
      for (const s of [0, 1]) { // each leg from the hip to the knee to the pedal, the right one (+z) on the crank's own side
        const l = pedalLeg(r.phase, s), z = s ? -0.11 : 0.11;
        bone(M.leg, 4 * i + 2 * s, l.hip, l.knee, z, pants); bone(M.leg, 4 * i + 2 * s + 1, l.knee, l.ankle, z, pants);
        M.shoes.setMatrixAt(2 * i + s, m.copy(base).multiply(t.makeTranslation(l.ankle[0], l.ankle[1], s ? -0.13 : 0.13)));
      }
    }
    for (const k in M) { M[k].count = k === 'leg' ? 4 * n : k === 'wheels' || k === 'shoes' ? 2 * n : k === 'helmet' ? hats : k === 'hair' ? hairs : n; M[k].instanceMatrix.needsUpdate = true; if (M[k].instanceColor) M[k].instanceColor.needsUpdate = true; }
  };
}
