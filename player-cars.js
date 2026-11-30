// Other players' cars as they really are: the nearest few are drawn with the full car model (the sedan or the VAZ, in
// the paint its driver chose), rigged and merged like the driven car; the rest keep their stand-in among the traffic
// cars (traffic-cars.js). make(type) → a car in buildCar()'s shape, or a promise of one (0 the sedan, 1 the VAZ); a
// model is made the first time it's needed and kept for the next car of its type.
import * as THREE from 'three';
import { rigCar, syncCar, repaint } from './drive-core.js';
import { mergeStatic } from './car-merge.js';
import { blobTex } from './world-kit.js';

const REACH = 120; // m from the camera: further off, the stand-in is as good
// → sync(cars, lit, eye, look) → the Set of cars it drew. cars: multiplayer.js cars ({ id, x, z, h, v, s, y, braking });
// lit: lamps on; eye: the camera's place; look(car) → { type, hex } (hex: the paint, null the factory's).
export function playerCars(scene, make, { max = 3, height } = {}) {
  const group = new THREE.Group(); group.name = 'player_cars'; scene.add(group);
  const shown = new Map(), spare = [[], []], drawn = new Set(); // shown: car id → its model
  const shade = new THREE.MeshBasicMaterial({ map: blobTex(0.35, 0.6), transparent: true, depthWrite: false });
  function build(type) {
    const slot = { type, rig: null, hex: undefined, st: { pos: new THREE.Vector3(), h: 0, steer: 0, spin: 0, roll: 0, pitch: 0 } };
    Promise.resolve().then(() => make(type)).then(C => {
      const rig = rigCar(C), under = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.1), shade);
      under.rotation.x = -Math.PI / 2; under.position.set(-0.05, 0.07, 0); under.renderOrder = 2; C.car.add(under); // the contact shadow
      mergeStatic(C.car); C.car.visible = false; group.add(C.car); slot.rig = rig;
    }).catch(() => {}); // (a model that doesn't load: its cars keep their stand-ins)
    return slot;
  }
  const far = (c, eye) => (c.x - eye.x) ** 2 + (c.z - eye.z) ** 2;
  return function sync(cars, lit, eye, look) {
    drawn.clear();
    const near = max ? cars.filter(c => far(c, eye) < REACH * REACH).sort((a, b) => far(a, eye) - far(b, eye)).slice(0, max) : [];
    for (const [id, slot] of shown) if (!near.some(c => c.id === id)) { shown.delete(id); if (slot.rig) slot.rig.car.visible = false; spare[slot.type].push(slot); }
    for (const c of near) {
      const L = look(c), type = L.type ? 1 : 0; let slot = shown.get(c.id);
      if (!slot) shown.set(c.id, slot = spare[type].pop() ?? build(type));
      if (!slot.rig) continue; // (still being made: the stand-in shows meanwhile)
      if (slot.hex !== L.hex) repaint(slot.rig.C, slot.hex = L.hex);
      const st = slot.st; st.pos.set(c.x, 0, c.z); st.h = c.h; st.spin = c.s / 0.308;
      syncCar(slot.rig, st, { braking: c.braking, reversing: c.v < -0.3 }, lit, height && ((x, z) => height(x, z, c.y)));
      slot.rig.C.headMat.emissiveIntensity = lit ? 6 : 0; slot.rig.car.visible = true; drawn.add(c);
    }
    return drawn;
  };
}
