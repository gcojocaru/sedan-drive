// The driven car's lamps as others would see them (real-map page): soft glows on the head, tail, brake and reverse
// lamps, and the light the rear lamps throw on the road behind at night. The white lamps bloom with post-processing, so
// there their sprites only help, and none by day; the bloom takes luminance and never passes a red lamp, so the red
// halos are the sprites' alone, at full strength either way.
// Call it before mergeStatic: it finds the lamps by their materials and names. → update(s, head, dark, post), each frame
// (s: step()'s { braking, reversing }; head: the headlights are on; dark: dusk or night; post: post-processing is on).
import * as THREE from 'three';

export function carLamps(car, C, glowTex) {
  const glow = c => new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const headGlow = glow(0xfff1dc), tailGlow = glow(0xff2a1a), revGlow = glow(0xffffff), tails = [], headLamp = new THREE.Box3();
  const centres = test => { const at = []; car.traverse(o => { if (o.isMesh && test(o)) at.push(car.worldToLocal(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()))); }); return at; };
  const sprite = (m, p, size) => { const s = new THREE.Sprite(m); s.position.copy(p); s.scale.setScalar(size); car.add(s); return s; };
  car.updateMatrixWorld(true);
  car.traverse(o => { if (o.isMesh && o.material === C.headMat) headLamp.expandByObject(o); });
  headLamp.applyMatrix4(car.matrixWorld.clone().invert());
  for (const l of C.lights.low) {
    const p = l.position.clone();
    // (the beams start at the nose, but the glow must sit on the model's lenses: a Dacia's are half a metre further back)
    if (headLamp.isEmpty()) p.x += 0.12;
    else p.set(Math.min(p.x, headLamp.max.x - 0.03), (headLamp.min.y + headLamp.max.y) / 2, Math.max(headLamp.min.z + 0.05, Math.min(headLamp.max.z - 0.05, p.z)));
    sprite(headGlow, p, 1.1);
  }
  const rear = centres(o => o.name === 'tail_brake' || o.material === C.tailMat || o.material === C.brakeRevMat)
    .filter((p, i, all) => all.findIndex(q => q.distanceTo(p) < 0.3) === i); // (one halo a lamp: the sedan's tail wraps round its corner)
  for (const p of rear) tails.push(sprite(tailGlow, p.add(new THREE.Vector3(-0.1, 0, 0)), 0.6));
  for (const p of centres(o => o.material === C.revMat)) sprite(revGlow, p.add(new THREE.Vector3(-0.1, 0, 0)), 0.5);
  // the road behind, lit red by the tails and brakes and white by the reversing lamps: a glow laid on the ground, as
  // under the street lamps (transparent, so mergeStatic leaves it alone)
  const back = rear.length ? Math.min(...rear.map(p => p.x)) : -2.2;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  road.name = 'rear_lamp_light'; road.position.set(back - 1.2, 0.06, 0); road.renderOrder = 3; road.visible = false; car.add(road);
  const RED = new THREE.Color(1, 0.05, 0.03), WHITE = new THREE.Color(1, 0.97, 0.92);

  return function update(s, head, dark, post) {
    const k = post ? 0.5 : 1;
    headGlow.opacity = head ? (dark ? 0.85 * k : post ? 0 : 0.25) : 0;
    tailGlow.opacity = s.braking ? (dark ? 1 : 0.35) : head && dark ? 0.7 : 0;
    for (const t of tails) t.scale.setScalar(s.braking ? 0.75 : 0.6); // (the brakes' halo spreads further than the tails')
    revGlow.opacity = s.reversing ? (dark ? 0.8 * k : post ? 0 : 0.3) : 0;
    const m = road.material; m.color.copy(s.reversing ? WHITE : RED);
    m.opacity = !dark ? 0 : s.reversing ? 0.3 : s.braking ? 0.22 : head ? 0.06 : 0; road.visible = m.opacity > 0;
  };
}
